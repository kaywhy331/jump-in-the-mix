import { config } from "dotenv";
import { fileURLToPath } from "node:url";

// Load this worktree's file before any application imports capture their settings.
// dotenv preserves values already supplied by the process environment.
config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

if (!process.env.DATABASE_URL?.trim() && !process.env.NETLIFY_DB_URL?.trim()) {
  console.error("Set DATABASE_URL (or NETLIFY_DB_URL) before running this database write command.");
  process.exit(1);
}
