import { Effect } from "effect";

import {
  hostPostgresLocal,
  nomeBancoDaIssue,
  portaPostgresLocal,
} from "../../src/banco/config-local";
import { carregarIdentidadesLocais, lerSenhaDemo } from "./carga-local";

const banco = nomeBancoDaIssue(process.env["MIND_ISSUE"]);
const url = `postgres://mind_app@${hostPostgresLocal}:${portaPostgresLocal}/${banco}`;
await Effect.runPromise(
  carregarIdentidadesLocais(
    url,
    {
      aluno: lerSenhaDemo("MIND_DEMO_SENHA_ALUNO"),
      admin: lerSenhaDemo("MIND_DEMO_SENHA_ADMIN"),
      plataforma: lerSenhaDemo("MIND_DEMO_SENHA_PLATAFORMA"),
    },
    new Date(),
  ),
);
console.log(`Identidades de demonstração carregadas no banco local ${banco}.`);
