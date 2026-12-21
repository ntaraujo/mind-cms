import { defineConfig } from "drizzle-kit";

const databaseUrl = process.env["DATABASE_URL"];
if (databaseUrl === undefined) {
  throw new Error("DATABASE_URL não definida");
}

export default defineConfig({
  dialect: "postgresql",
  schema: [
    "./packages/servidor/src/banco/schema.ts",
    "./packages/servidor/modulos/eventos-ao-vivo/schema.ts",
    "./packages/servidor/modulos/midia/schema.ts",
    "./packages/servidor/modulos/integracoes/schema.ts",
    "./packages/servidor/modulos/progresso/schema.ts",
    "./packages/servidor/modulos/recomendacao/schema.ts",
    "./packages/servidor/modulos/bem-estar/schema.ts",
    "./packages/servidor/modulos/notificacoes/schema.ts",
    "./packages/servidor/modulos/tutor/schema.ts",
  ],
  out: "./packages/servidor/migrations",
  dbCredentials: {
    url: databaseUrl,
  },
  entities: {
    roles: true,
  },
});
