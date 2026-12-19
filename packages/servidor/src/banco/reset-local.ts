import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client, Pool } from "pg";

const urlAdmin = "postgres://postgres@localhost:55432/postgres";
const urlBancoLocal = "postgres://postgres@localhost:55432/mind_cms";

const admin = new Client({ connectionString: urlAdmin });
await admin.connect();
await admin.query("DROP DATABASE IF EXISTS mind_cms WITH (FORCE)");
await admin.query("DROP ROLE IF EXISTS mind_app");
await admin.query("CREATE DATABASE mind_cms");
await admin.end();

const cliente = new Pool({ connectionString: urlBancoLocal });
const banco = drizzle({ client: cliente });
await migrate(banco, {
  migrationsFolder: "packages/servidor/migrations",
});
await cliente.end();

console.log("Banco local recriado e migrations aplicadas.");
