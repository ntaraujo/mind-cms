import { empresaSchema, type Empresa } from "@mind/contrato";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import {
  hostPostgresLocal,
  nomeBancoDaIssue,
  portaPostgresLocal,
} from "../../src/banco/config-local";
import { empresas, pacotesContratados, politicasRetencao } from "./schema";

const banco = nomeBancoDaIssue(process.env["MIND_ISSUE"]);
// IDs de demonstração que coincidem com os vínculos do seed de Identidade.
const demonstracao: readonly Empresa[] = [
  empresaSchema.parse({
    id: "empresa-lumen",
    nome: "Lumen Energia",
    pacote: {
      jornadas: ["jornada-flow"],
      cursos: ["curso-produtividade-sustentavel-e-burnout"],
    },
    retencao: { conversasTutorDias: 30 },
  }),
  empresaSchema.parse({
    id: "empresa-ponte",
    nome: "Ponte Seguros",
    pacote: {
      jornadas: ["jornada-mastery"],
      cursos: ["curso-riscos-psicossociais-no-trabalho"],
    },
    retencao: { conversasTutorDias: 90 },
  }),
];

const cliente = new Pool({
  host: hostPostgresLocal,
  port: portaPostgresLocal,
  database: banco,
  user: "postgres",
  password: "",
  ssl: false,
});
try {
  const db = drizzle({ client: cliente });
  // Seed explícito para um banco recém-recriado, sem eventos de negócio.
  await db.transaction(async (tx) => {
    for (const empresa of demonstracao) {
      await tx
        .insert(empresas)
        .values({ empresaId: empresa.id, nome: empresa.nome });
      await tx
        .insert(pacotesContratados)
        .values({ empresaId: empresa.id, ...empresa.pacote });
      await tx
        .insert(politicasRetencao)
        .values({ empresaId: empresa.id, ...empresa.retencao });
    }
  });
} finally {
  await cliente.end();
}

console.log(`Empresas de demonstração carregadas no banco local ${banco}.`);
