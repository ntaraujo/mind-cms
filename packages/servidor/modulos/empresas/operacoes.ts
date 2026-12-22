import {
  eventoDominioIdSchema,
  type Empresa,
  type EmpresaId,
  type PacoteContratado,
  type RetencaoEmpresa,
} from "@mind/contrato";
import { asc, eq, sql } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { empresas, pacotesContratados, politicasRetencao } from "./schema";

export class EmpresaNaoEncontrada extends Data.TaggedError(
  "EmpresaNaoEncontrada",
)<{}> {}

const exigirLinha = <A>(linhas: readonly A[]) => {
  const linha = linhas[0];
  return linha === undefined
    ? Effect.fail(new EmpresaNaoEncontrada())
    : Effect.succeed(linha);
};

const idDoContexto = sql<string>`current_setting('app.empresa_id', true)`;

const dadosEmpresas = ({ consultas }: TransacaoComContexto) =>
  consultas
    .select({
      id: empresas.empresaId,
      nome: empresas.nome,
      pacote: {
        jornadas: pacotesContratados.jornadas,
        cursos: pacotesContratados.cursos,
      },
      retencao: { conversasTutorDias: politicasRetencao.conversasTutorDias },
    })
    .from(empresas)
    .innerJoin(
      pacotesContratados,
      eq(pacotesContratados.empresaId, empresas.empresaId),
    )
    .innerJoin(
      politicasRetencao,
      eq(politicasRetencao.empresaId, empresas.empresaId),
    );

export const existeEmpresa = (
  { consultas }: TransacaoComContexto,
  empresaId: EmpresaId,
) =>
  consultas
    .select({ id: empresas.empresaId })
    .from(empresas)
    .where(eq(empresas.empresaId, empresaId))
    .pipe(Effect.map(([registro]) => registro !== undefined));

export const obterPacoteVigente = (
  { consultas }: TransacaoComContexto,
  empresaId: EmpresaId,
) =>
  consultas
    .select({
      jornadas: pacotesContratados.jornadas,
      cursos: pacotesContratados.cursos,
    })
    .from(pacotesContratados)
    .where(eq(pacotesContratados.empresaId, empresaId))
    .pipe(Effect.flatMap(exigirLinha));

export const listarEmpresas = (tx: TransacaoComContexto) =>
  dadosEmpresas(tx).orderBy(asc(empresas.nome), asc(empresas.empresaId));

export const obterEmpresaPropria = (tx: TransacaoComContexto) =>
  dadosEmpresas(tx)
    .where(eq(empresas.empresaId, idDoContexto))
    .pipe(Effect.flatMap(exigirLinha));

/** Implementação da rota pública empresas.configuracao. */
export const obterConfiguracaoEmpresa = ({ consultas }: TransacaoComContexto) =>
  consultas
    .select({
      pacote: {
        jornadas: pacotesContratados.jornadas,
        cursos: pacotesContratados.cursos,
      },
      retencao: { conversasTutorDias: politicasRetencao.conversasTutorDias },
    })
    .from(pacotesContratados)
    .innerJoin(
      politicasRetencao,
      eq(pacotesContratados.empresaId, politicasRetencao.empresaId),
    )
    .where(eq(pacotesContratados.empresaId, idDoContexto))
    .pipe(Effect.flatMap(exigirLinha));

export const habilitarAcessoPlataforma = ({
  consultas,
}: TransacaoComContexto) =>
  consultas.execute(
    sql`select set_config('app.empresas_plataforma', 'true', true)`,
  );

const envelope = (empresa: EmpresaId) => ({
  id: eventoDominioIdSchema.parse(crypto.randomUUID()),
  versao: 1,
  empresa,
  ocorridoEm: new Date().toISOString(),
});

const apresentarPacote = ({ jornadas, cursos }: PacoteContratado) => ({
  jornadas: [...jornadas],
  cursos: [...cursos],
});

export const criarEmpresa = (
  { consultas, registrarEvento }: TransacaoComContexto,
  empresa: Empresa,
) =>
  Effect.gen(function* () {
    yield* consultas
      .insert(empresas)
      .values({ empresaId: empresa.id, nome: empresa.nome });
    yield* consultas
      .insert(pacotesContratados)
      .values({ empresaId: empresa.id, ...empresa.pacote });
    yield* consultas
      .insert(politicasRetencao)
      .values({ empresaId: empresa.id, ...empresa.retencao });
    yield* registrarEvento({
      ...envelope(empresa.id),
      tipo: "empresa.criada",
      payload: empresa,
    });
    return {
      id: empresa.id,
      nome: empresa.nome,
      pacote: apresentarPacote(empresa.pacote),
      retencao: { conversasTutorDias: empresa.retencao.conversasTutorDias },
    };
  });

export const alterarPacote = (
  { consultas, registrarEvento }: TransacaoComContexto,
  empresaId: EmpresaId,
  pacote: PacoteContratado,
) =>
  Effect.gen(function* () {
    yield* consultas
      .update(pacotesContratados)
      .set(pacote)
      .where(eq(pacotesContratados.empresaId, empresaId))
      .returning({ empresaId: pacotesContratados.empresaId })
      .pipe(Effect.flatMap(exigirLinha));
    yield* registrarEvento({
      ...envelope(empresaId),
      tipo: "pacote.alterado",
      payload: { empresaId, pacote },
    });
    return apresentarPacote(pacote);
  });

export const alterarRetencao = (
  { consultas }: TransacaoComContexto,
  empresaId: EmpresaId,
  retencao: RetencaoEmpresa,
) =>
  consultas
    .update(politicasRetencao)
    .set(retencao)
    .where(eq(politicasRetencao.empresaId, empresaId))
    .returning({ conversasTutorDias: politicasRetencao.conversasTutorDias })
    .pipe(Effect.flatMap(exigirLinha));
