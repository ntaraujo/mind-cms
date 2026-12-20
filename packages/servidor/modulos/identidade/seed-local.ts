import { senhaMaxima, senhaMinima } from "@mind/contrato";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

import {
  hostPostgresLocal,
  nomeBancoDaIssue,
  portaPostgresLocal,
} from "../../src/banco/config-local";
import { transacaoIdentidade } from "./auth";
import { gerarHashSenha } from "./hash-credencial";
import {
  contaIdentidade,
  empresaIdentidade,
  membroIdentidade,
  nomeCertificadoIdentidade,
  usuarioIdentidade,
} from "./schema";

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

const membros = [
  {
    id: "usuario-marina",
    nome: "Marina Duarte",
    email: "marina.duarte@lumenenergia.com.br",
    empresaId: "empresa-lumen",
    senha: lerSenhaDemo("MIND_DEMO_SENHA_ALUNO"),
    papel: "aluno",
    global: "usuario",
  },
  {
    id: "usuario-admin-lumen",
    nome: "Admin Lumen",
    email: "admin@lumenenergia.com.br",
    empresaId: "empresa-lumen",
    senha: lerSenhaDemo("MIND_DEMO_SENHA_ADMIN"),
    papel: "admin",
    global: "usuario",
  },
  {
    id: "usuario-plataforma",
    nome: "Plataforma Mind",
    email: "plataforma@mind.example",
    empresaId: "empresa-lumen",
    senha: lerSenhaDemo("MIND_DEMO_SENHA_PLATAFORMA"),
    papel: "aluno",
    global: "plataforma",
  },
] satisfies ReadonlyArray<{
  id: string;
  nome: string;
  email: string;
  empresaId: string;
  senha: string;
  papel: "aluno" | "admin";
  global: "usuario" | "plataforma";
}>;

const banco = nomeBancoDaIssue(process.env["MIND_ISSUE"]);
const url = `postgres://mind_app@${hostPostgresLocal}:${portaPostgresLocal}/${banco}`;
const empresas = [
  { id: "empresa-lumen", name: "Lumen Energia", slug: "lumen-energia" },
  { id: "empresa-ponte", name: "Ponte Seguros", slug: "ponte-seguros" },
];
await Effect.runPromise(
  transacaoIdentidade(url, { tipo: "credenciais" }, async (tx) => {
    const agora = new Date();
    for (const empresa of empresas) {
      await tx.execute(
        sql`select set_config('app.empresa_id', ${empresa.id}, true)`,
      );
      await tx
        .insert(empresaIdentidade)
        .values({ ...empresa, createdAt: agora });
    }
    for (const membro of membros) {
      await tx.execute(
        sql`select set_config('app.empresa_id', ${membro.empresaId}, true)`,
      );
      const derivada = await gerarHashSenha(membro.senha);
      await tx.insert(usuarioIdentidade).values({
        id: membro.id,
        name: membro.nome,
        email: membro.email,
        emailVerified: true,
        role: membro.global,
      });
      await tx.insert(contaIdentidade).values({
        id: crypto.randomUUID(),
        accountId: membro.id,
        providerId: "credential",
        userId: membro.id,
        password: `${derivada.sal}:${derivada.hash}`,
      });
      await tx.insert(membroIdentidade).values({
        id: crypto.randomUUID(),
        organizationId: membro.empresaId,
        userId: membro.id,
        role: membro.papel,
        createdAt: agora,
      });
      if (membro.papel === "aluno") {
        await tx.insert(nomeCertificadoIdentidade).values({
          empresaId: membro.empresaId,
          usuarioId: membro.id,
          nome: membro.nome,
        });
      }
    }
    await tx.execute(
      sql`select set_config('app.empresa_id', 'empresa-ponte', true)`,
    );
    await tx.insert(membroIdentidade).values({
      id: crypto.randomUUID(),
      organizationId: "empresa-ponte",
      userId: "usuario-marina",
      role: "aluno",
      createdAt: new Date(agora.getTime() + 1),
    });
    await tx.insert(nomeCertificadoIdentidade).values({
      empresaId: "empresa-ponte",
      usuarioId: "usuario-marina",
      nome: "Marina Duarte",
    });
  }),
);
console.log(`Identidades de demonstração carregadas no banco local ${banco}.`);
