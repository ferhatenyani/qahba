// Applies SQL migrations in ./drizzle to the Neon database (runs before `next build`).
// Without DATABASE_URL it does nothing: the local embedded database migrates itself.
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] DATABASE_URL absent — base locale utilisée, rien à faire.");
  process.exit(0);
}
await migrate(drizzle(neon(url)), { migrationsFolder: "./drizzle" });
console.log("[migrate] Base de données à jour.");
