import type { ContextoAutenticado } from "@mind/contrato";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

import { empresasDemonstracao } from "../../../seed/src/empresas";
import { carregarParticipantesDemonstracao } from "../../../seed/src/participantes";
import type { transacaoIdentidade } from "./auth";
import { gerarHashSenha } from "./hash-credencial";
import {
  contaIdentidade,
  empresaIdentidade,
  membroIdentidade,
  usuarioIdentidade,
} from "./schema";

type TransacaoCargaIdentidade = Parameters<
  Parameters<typeof transacaoIdentidade>[2]
>[0];

export const emailPlataformaDemonstracao = "laura.nascimento@mind.example";

export const carregarIdentidadesDemonstracao = async (
  tx: TransacaoCargaIdentidade,
  senhas: { aluno: string; admin: string; plataforma: string },
  agora: Date,
) => {
  const participantesDemonstracao = await Effect.runPromise(
    carregarParticipantesDemonstracao(),
  );
  const criadoEm = new Date(agora.getTime() - 72 * 86_400_000);
  const vinculadoEm = new Date(criadoEm.getTime() + 1);
  const perfis = [
    {
      id: "usuario-marina",
      nome: "Marina Duarte",
      email: "marina.duarte@lumen.example",
      empresaId: "empresa-lumen",
      senha: senhas.aluno,
      papel: "aluno",
      global: "usuario",
    },
    {
      id: "usuario-admin-lumen",
      nome: "Renata Azevedo",
      email: "renata.azevedo@lumen.example",
      empresaId: "empresa-lumen",
      senha: senhas.admin,
      papel: "admin",
      global: "usuario",
    },
    {
      id: "usuario-equipe-plataforma",
      nome: "Laura Nascimento",
      email: emailPlataformaDemonstracao,
      empresaId: "empresa-lumen",
      senha: senhas.plataforma,
      papel: "aluno",
      global: "plataforma",
    },
  ] as const;
  for (const empresa of empresasDemonstracao) {
    await tx.execute(
      sql`select set_config('app.empresa_id', ${empresa.id}, true)`,
    );
    await tx.insert(empresaIdentidade).values({
      id: empresa.id,
      name: empresa.nome,
      slug: empresa.nome.toLowerCase().replaceAll(" ", "-"),
      createdAt: criadoEm,
    });
  }
  for (const perfil of perfis) {
    await tx.execute(
      sql`select set_config('app.empresa_id', ${perfil.empresaId}, true)`,
    );
    const derivada = await gerarHashSenha(perfil.senha);
    await tx.insert(usuarioIdentidade).values({
      id: perfil.id,
      name: perfil.nome,
      email: perfil.email,
      emailVerified: true,
      role: perfil.global,
      createdAt: criadoEm,
      updatedAt: criadoEm,
    });
    await tx.insert(contaIdentidade).values({
      id: crypto.randomUUID(),
      accountId: perfil.id,
      providerId: "credential",
      userId: perfil.id,
      password: `${derivada.sal}:${derivada.hash}`,
    });
    await tx.insert(membroIdentidade).values({
      id: crypto.randomUUID(),
      organizationId: perfil.empresaId,
      userId: perfil.id,
      role: perfil.papel,
      nomeCertificado: perfil.papel === "aluno" ? perfil.nome : null,
      createdAt: vinculadoEm,
    });
  }
  for (const { empresaId, membro } of participantesDemonstracao) {
    await tx.execute(
      sql`select set_config('app.empresa_id', ${empresaId}, true)`,
    );
    await tx.insert(usuarioIdentidade).values({
      id: membro.usuarioId,
      name: membro.nome,
      email: membro.email,
      emailVerified: true,
      role: "usuario",
      createdAt: criadoEm,
      updatedAt: criadoEm,
    });
    await tx.insert(membroIdentidade).values({
      id: crypto.randomUUID(),
      organizationId: empresaId,
      userId: membro.usuarioId,
      role: "aluno",
      nomeCertificado: membro.nome,
      createdAt: vinculadoEm,
    });
  }
  await tx.execute(
    sql`select set_config('app.empresa_id', 'empresa-ponte', true)`,
  );
  await tx.insert(membroIdentidade).values({
    id: crypto.randomUUID(),
    organizationId: "empresa-ponte",
    userId: "usuario-marina",
    role: "aluno",
    nomeCertificado: "Marina Duarte",
    createdAt: new Date(vinculadoEm.getTime() + 1),
  });
  const nomesCertificados = [
    ...perfis
      .filter((perfil) => perfil.papel === "aluno")
      .map((perfil) => ({
        empresaId: perfil.empresaId,
        usuarioId: perfil.id,
        nome: perfil.nome,
      })),
    ...participantesDemonstracao.map(({ empresaId, membro }) => ({
      empresaId,
      usuarioId: membro.usuarioId,
      nome: membro.nome,
    })),
    {
      empresaId: "empresa-ponte",
      usuarioId: perfis[0].id,
      nome: perfis[0].nome,
    },
  ];
  return ({
    empresaId,
    usuarioId,
  }: Pick<ContextoAutenticado, "empresaId" | "usuarioId">) => {
    const vinculo = nomesCertificados.find(
      (item) => item.empresaId === empresaId && item.usuarioId === usuarioId,
    );
    return vinculo === undefined
      ? Effect.fail(new Error("Vínculo de certificado ausente na carga"))
      : Effect.succeed(vinculo.nome);
  };
};
