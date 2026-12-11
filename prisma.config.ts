// Prisma CLI config. Next.js loads .env.local itself at runtime; the CLI
// (migrate, studio, etc.) needs it loaded explicitly here.
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: ".env.local" });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // CLI commands (migrate, studio, db seed) use the direct/non-pooled
    // connection; the running app uses the pooled DATABASE_URL instead,
    // via the pg driver adapter in src/lib/prisma.ts. DATABASE_URL_UNPOOLED
    // is written automatically by the Neon CLI (`neon init`/`env pull`);
    // DIRECT_DATABASE_URL remains as an override for non-Neon setups.
    url:
      process.env["DIRECT_DATABASE_URL"] ??
      process.env["DATABASE_URL_UNPOOLED"] ??
      process.env["DATABASE_URL"],
  },
});
