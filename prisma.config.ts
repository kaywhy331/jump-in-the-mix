import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "dotenv";
import { defineConfig } from "prisma/config";

const worktreeEnvPath = fileURLToPath(new URL(".env", import.meta.url));
if (existsSync(worktreeEnvPath)) {
  const parsed = parse(readFileSync(worktreeEnvPath, "utf8"));
  for (const [key, value] of Object.entries(parsed)) {
    if (!Object.prototype.hasOwnProperty.call(process.env, key)) process.env[key] = value;
  }
}

const databaseUrl = process.env.DATABASE_URL?.trim() || process.env.NETLIFY_DB_URL?.trim() || undefined;
// Prisma permits generation without a URL and refuses database commands itself.
if (!databaseUrl) console.warn("DATABASE_URL (or NETLIFY_DB_URL) is required for database commands; generation can run without it.");

export default defineConfig({
  schema: "prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts"
  },
  datasource: {
    url: databaseUrl
  }
});
