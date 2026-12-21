import {
  regrasRecomendacaoPorEmpresaSchema,
  type EmpresaId,
  type EventoDaEmpresa,
  type PerfilAluno,
  type RegraRecomendacao,
  type UsuarioId,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import type { ArquivosConteudo } from "./dados/catalogo";

const caminhoRegras = "demonstracao/regras-recomendacao.json";

/** O arquivo de regras de recomendação falta ou não segue o contrato. */
export class ArquivoRegrasRecomendacaoInvalido extends Data.TaggedError(
  "ArquivoRegrasRecomendacaoInvalido",
)<{
  readonly caminho: string;
  readonly cause: unknown;
}> {}

export const carregarRegrasRecomendacao = (arquivos: ArquivosConteudo) =>
  Effect.gen(function* () {
    const arquivo = arquivos.get(caminhoRegras);
    if (arquivo === undefined)
      return yield* Effect.fail(
        new ArquivoRegrasRecomendacaoInvalido({
          caminho: caminhoRegras,
          cause: "ausente",
        }),
      );
    const porEmpresa = yield* Effect.try({
      try: () => regrasRecomendacaoPorEmpresaSchema.parse(JSON.parse(arquivo)),
      catch: (cause) =>
        new ArquivoRegrasRecomendacaoInvalido({
          caminho: caminhoRegras,
          cause,
        }),
    });
    return new Map(
      porEmpresa.map(({ empresaId, regras }) => [empresaId, regras]),
    );
  });

export const selecionarRegrasPorIndicador = (
  regras: readonly RegraRecomendacao[],
  eventos: readonly Extract<EventoDaEmpresa, { tipo: "sinal.recebido" }>[],
  empresaId: EmpresaId,
  usuarioId: UsuarioId,
  perfil: PerfilAluno | null,
  agora: string,
) => {
  const instante = Date.parse(agora);
  const recentes = new Map<
    string,
    Extract<EventoDaEmpresa, { tipo: "sinal.recebido" }>
  >();
  const sinais = [...eventos]
    .filter(({ empresa, ocorridoEm, payload }) => {
      return (
        empresaId === empresa &&
        usuarioId === payload.usuarioId &&
        payload.sinal.tipo === "indicador" &&
        Date.parse(ocorridoEm) <= instante
      );
    })
    .sort(
      (a, b) =>
        b.ocorridoEm.localeCompare(a.ocorridoEm) || b.id.localeCompare(a.id),
    );
  for (const evento of sinais) {
    const { origem, sinal } = evento.payload;
    if (sinal.tipo !== "indicador") continue;
    const chave = JSON.stringify([
      origem.tipo === "integracao"
        ? [origem.tipo, origem.chaveApiId]
        : [origem.tipo],
      sinal.tipo,
      sinal.indicador,
    ]);
    if (!recentes.has(chave)) recentes.set(chave, evento);
  }
  const vigentes = [...recentes.values()].filter(
    ({ payload }) =>
      payload.validoAte === null || Date.parse(payload.validoAte) > instante,
  );
  return [...regras]
    .sort((a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id))
    .flatMap((regra) => {
      const condicao = regra.condicao;
      if (
        condicao.tipo !== "indicador" ||
        (condicao.requerLideranca && perfil?.lidera !== true)
      )
        return [];
      const evento = vigentes.find(
        ({ payload }) =>
          payload.sinal.tipo === "indicador" &&
          payload.sinal.indicador === condicao.indicador &&
          payload.sinal.nivel === condicao.nivel,
      );
      return evento === undefined ? [] : [{ regra, evento }];
    });
};
