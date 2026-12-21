import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client, Pool } from "pg";

import {
  hostPostgresLocal,
  nomeBancoDaIssue,
  portaPostgresLocal,
} from "./config-local";

const database = nomeBancoDaIssue(process.env["MIND_ISSUE"]);
const conexaoAdmin = {
  host: hostPostgresLocal,
  port: portaPostgresLocal,
  user: "postgres",
  password: "",
  ssl: false,
};

const admin = new Client({ ...conexaoAdmin, database: "postgres" });
await admin.connect();
try {
  // O nome tem alfabeto fixo (prefixo + número) e nunca designa o banco integrado.
  await admin.query(`DROP DATABASE IF EXISTS "${database}"`);
  await admin.query(`CREATE DATABASE "${database}"`);
} finally {
  await admin.end();
}

const cliente = new Pool({
  ...conexaoAdmin,
  database,
  options: "-c search_path=public",
});
try {
  const banco = drizzle({ client: cliente });
  await migrate(banco, {
    migrationsFolder: "packages/servidor/migrations",
  });
} finally {
  await cliente.end();
}

console.log(`Banco local ${database} recriado e migrations aplicadas.`);
