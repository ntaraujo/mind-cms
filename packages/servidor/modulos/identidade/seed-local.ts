import { senhaMaxima, senhaMinima } from "@mind/contrato";
import { Effect } from "effect";

import {
  hostPostgresLocal,
  nomeBancoDaIssue,
  portaPostgresLocal,
} from "../../src/banco/config-local";
import { carregarIdentidadesLocais } from "./carga-local";

const lerSenhaDemo = (variavel: string) => {
  const valor = process.env[variavel];
  if (
    valor === undefined ||
    valor.length < senhaMinima ||
    valor.length > senhaMaxima
  ) {
    throw new Error(
      `Defina ${variavel} com ${senhaMinima} a ${senhaMaxima} caracteres`,
    );
  }
  return valor;
};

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
