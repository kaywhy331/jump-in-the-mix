import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const repo = fileURLToPath(new URL("..", import.meta.url));
const entries = [
  { file: "prisma/seed.ts", args: [] },
  { file: "scripts/bootstrap-admin-owner.ts", args: ["--email", "owner@example.test"] },
  { file: "scripts/issue-password-reset-link.ts", args: ["owner@example.test"] }
];
const fixtures: string[] = [];
afterEach(() => { for (const directory of fixtures.splice(0)) rmSync(directory, { recursive: true, force: true }); });

// Copy the real entry points and their libraries: neither dotenv nor the tsconfig
// alias can escape to a developer's .env. No test ever opens a database connection.
function checkout() {
  const directory = mkdtempSync(join(tmpdir(), "jitm-database-guard-"));
  fixtures.push(directory);
  cpSync(join(repo, "src/lib"), join(directory, "src/lib"), { recursive: true });
  symlinkSync(join(repo, "src/generated"), join(directory, "src/generated"), "dir");
  symlinkSync(join(repo, "node_modules"), join(directory, "node_modules"), "dir");
  for (const file of [...entries.map(entry => entry.file), "scripts/lib/require-database-url.ts", "prisma.config.ts", "tsconfig.json", "package.json"]) {
    mkdirSync(dirname(join(directory, file)), { recursive: true });
    cpSync(join(repo, file), join(directory, file));
  }
  // Intercept the transport, not Prisma's query methods. This catches import-time
  // work and the actual pg adapter, even on CI with Postgres on localhost:5432.
  writeFileSync(join(directory, "deny-connect.cjs"), `
const net = require("node:net");
const fs = require("node:fs");
net.Socket.prototype.connect = function (...args) {
  if (Array.isArray(args[0])) args = args[0];
  const options = typeof args[0] === "object" ? args[0] : { port: args[0], host: args[1] };
  // tsx probes its optional parent IPC pipe even under node --import. Refuse it
  // without opening a socket; it is not a database attempt.
  if (typeof options.path === "string" && /[\\/]tsx-\\d+[\\/]\\d+\\.pipe$/.test(options.path)) {
    queueMicrotask(() => this.emit("error", new Error("Test IPC disabled")));
    return this;
  }
  fs.appendFileSync(${JSON.stringify(join(directory, "connections.jsonl"))}, JSON.stringify({ host: options.host, port: options.port }) + "\\n");
  process.exit(86);
};
`);
  return directory;
}

function run(directory: string, entry: typeof entries[number], values: Partial<NodeJS.ProcessEnv> = {}, cwd = directory) {
  const trace = join(directory, "connections.jsonl");
  rmSync(trace, { force: true });
  const result = spawnSync(process.execPath, ["--require", join(directory, "deny-connect.cjs"), "--import", "tsx", join(directory, entry.file), ...entry.args], {
    cwd, encoding: "utf8", timeout: 20_000,
    // Allowlist: no inherited database address, dotenv override, Node preload or
    // tsx config can bypass the fixture or reach the machine's real databases.
    env: { PATH: process.env.PATH, HOME: directory, NODE_ENV: "development", TSX_DISABLE_CACHE: "1", ...values }
  });
  expect(result.error).toBeUndefined();
  expect(result.signal).toBeNull();
  return {
    status: result.status, stdout: result.stdout, stderr: result.stderr,
    connections: existsSync(trace) ? readFileSync(trace, "utf8").trim().split("\n").map(line => JSON.parse(line)) : []
  };
}

function refused(result: ReturnType<typeof run>) {
  expect(result.status).toBe(1);
  expect(result.stdout).toBe("");
  expect(result.stderr.trim().split("\n")).toHaveLength(1);
  expect(result.stderr).toContain("DATABASE_URL");
  expect(result.connections).toEqual([]);
}

function intercepted(result: ReturnType<typeof run>, port: number) {
  expect(result.status).toBe(86);
  expect(result.connections).toEqual([{ host: "127.0.0.1", port }]);
  expect(result.stdout + result.stderr).not.toContain("postgresql://");
}

describe.each(entries)("database address guard: $file", entry => {
  it.each([undefined, "", " \t\n"])("refuses absent/blank addresses (%j) before connecting", value => {
    refused(run(checkout(), entry, { DATABASE_URL: value, NETLIFY_DB_URL: value }));
  });

  it("runs before application import-time connections", () => {
    const directory = checkout();
    const client = join(directory, "src/lib/prisma.ts");
    writeFileSync(client, 'import net from "node:net"; net.connect(5432, "127.0.0.1");\n' + readFileSync(client, "utf8"));
    refused(run(directory, entry));
  });

  it.each(["test", "production"] as const)("also refuses before imports in %s mode", NODE_ENV => {
    refused(run(checkout(), entry, { NODE_ENV }));
  });

  it("detects the real unguarded entry point without allowing a connection", () => {
    const directory = checkout();
    const file = join(directory, entry.file);
    writeFileSync(file, readFileSync(file, "utf8").replace(/^import [^\n]*require-database-url[^\n]*\n/m, ""));
    const result = run(directory, entry);
    expect(result.status).toBe(86);
    expect(result.connections).toHaveLength(1);
    expect(result.connections[0].port).toBe(5432);
  });

  it("keeps DATABASE_URL ahead of NETLIFY_DB_URL", () => {
    intercepted(run(checkout(), entry, {
      DATABASE_URL: " postgresql://fixture@127.0.0.1:6541/jitm_design_guard ",
      NETLIFY_DB_URL: "postgresql://fixture@127.0.0.1:6542/jitm_design_guard"
    }), 6541);
  });

  it.each([undefined, "", " \t"])("accepts NETLIFY_DB_URL when DATABASE_URL is absent/blank (%j)", value => {
    intercepted(run(checkout(), entry, {
      DATABASE_URL: value, NETLIFY_DB_URL: " postgresql://fixture@127.0.0.1:6542/jitm_design_guard "
    }), 6542);
  });

  it("loads this worktree's .env before the client captures its address", () => {
    const directory = checkout();
    writeFileSync(join(directory, ".env"), "DATABASE_URL=postgresql://fixture@127.0.0.1:6543/jitm_design_guard\n");
    const elsewhere = join(directory, "elsewhere");
    mkdirSync(elsewhere);
    writeFileSync(join(elsewhere, ".env"), "DATABASE_URL=postgresql://fixture@127.0.0.1:6544/jitm_design_guard\n");
    intercepted(run(directory, entry, {}, elsewhere), 6543);
  });

  it("keeps process values ahead of .env, including explicitly empty values", () => {
    const directory = checkout();
    writeFileSync(join(directory, ".env"), "DATABASE_URL=postgresql://fixture@127.0.0.1:6543/jitm_design_guard\nNETLIFY_DB_URL=postgresql://fixture@127.0.0.1:6544/jitm_design_guard\n");
    intercepted(run(directory, entry, { DATABASE_URL: "postgresql://fixture@127.0.0.1:6541/jitm_design_guard" }), 6541);
    refused(run(directory, entry, { DATABASE_URL: "", NETLIFY_DB_URL: "" }));
  });
});

describe("Prisma config address selection", () => {
  function config(directory: string, values: Partial<NodeJS.ProcessEnv> = {}, cwd = directory) {
    const file = "scripts/read-config.ts";
    writeFileSync(join(directory, file), `import config from "../prisma.config";
console.log(config.datasource?.url === undefined ? "ABSENT" : new URL(config.datasource.url).port);
`);
    return run(directory, { file, args: [] }, values, cwd);
  }

  it.each([undefined, "", " \t"])("omits an absent/blank address (%j) and names DATABASE_URL", value => {
    const result = config(checkout(), { DATABASE_URL: value, NETLIFY_DB_URL: value });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe("ABSENT");
    expect(result.stderr).toContain("DATABASE_URL");
    expect(result.connections).toEqual([]);
  });

  it("preserves dotenv loading and process precedence", () => {
    const directory = checkout();
    writeFileSync(join(directory, ".env"), "DATABASE_URL=postgresql://fixture@127.0.0.1:6543/jitm_design_guard\n");
    expect(config(directory).stdout.trim()).toBe("6543");
    expect(config(directory, { DATABASE_URL: " postgresql://fixture@127.0.0.1:6541/jitm_design_guard ", NETLIFY_DB_URL: "postgresql://fixture@127.0.0.1:6542/jitm_design_guard" }).stdout.trim()).toBe("6541");
    expect(config(directory, { DATABASE_URL: " ", NETLIFY_DB_URL: " postgresql://fixture@127.0.0.1:6542/jitm_design_guard " }).stdout.trim()).toBe("6542");
  });

  it("ignores foreign cwd .env, DOTENV_CONFIG_PATH and DOTENV_CONFIG_OVERRIDE=true", () => {
    const directory = checkout();
    const elsewhere = join(directory, "elsewhere");
    mkdirSync(elsewhere);
    const foreignEnv = join(elsewhere, ".env");
    writeFileSync(foreignEnv, "DATABASE_URL=postgresql://fixture@127.0.0.1:6544/jitm_design_guard\n");

    // Foreign cwd .env without a worktree .env stays absent.
    const fromForeignCwd = config(directory, {}, elsewhere);
    expect(fromForeignCwd.status).toBe(0);
    expect(fromForeignCwd.stdout.trim()).toBe("ABSENT");

    // DOTENV_CONFIG_PATH pointing at a foreign .env is ignored.
    const viaConfigPath = config(directory, { DOTENV_CONFIG_PATH: foreignEnv });
    expect(viaConfigPath.status).toBe(0);
    expect(viaConfigPath.stdout.trim()).toBe("ABSENT");

    // Worktree .env wins over foreign cwd/.env, and exported DATABASE_URL wins over DOTENV_CONFIG_OVERRIDE=true.
    writeFileSync(join(directory, ".env"), "DATABASE_URL=postgresql://fixture@127.0.0.1:6543/jitm_design_guard\n");
    expect(config(directory, { DOTENV_CONFIG_PATH: foreignEnv }, elsewhere).stdout.trim()).toBe("6543");
    expect(config(directory, {
      DATABASE_URL: "postgresql://fixture@127.0.0.1:6541/jitm_design_guard",
      DOTENV_CONFIG_PATH: foreignEnv,
      DOTENV_CONFIG_OVERRIDE: "true"
    }, elsewhere).stdout.trim()).toBe("6541");
  });
});
