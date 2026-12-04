import "dotenv/config";
import { defineConfig } from "prisma/config";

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
