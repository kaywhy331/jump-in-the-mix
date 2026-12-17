import { parse } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Load this worktree's file before any application imports capture their settings.
// Preserve values already supplied by the process environment and ignore DOTENV_CONFIG_* overrides.
const worktreeEnvPath = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(worktreeEnvPath)) {
  const parsed = parse(readFileSync(worktreeEnvPath, "utf8"));
  for (const [key, value] of Object.entries(parsed)) {
    if (!Object.prototype.hasOwnProperty.call(process.env, key)) process.env[key] = value;
  }
}

if (!process.env.DATABASE_URL?.trim() && !process.env.NETLIFY_DB_URL?.trim()) {
  console.error("Set DATABASE_URL (or NETLIFY_DB_URL) before running this database write command.");
  process.exit(1);
}
