import type {
  EmpresaId,
  PerfilAluno,
  RegraRecomendacao,
  UsuarioId,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { recomendacaoPerfis, recomendacaoRegras } from "./schema";

export class ContextoCargaRecomendacaoInvalido extends Data.TaggedError(
  "ContextoCargaRecomendacaoInvalido",
)<{}> {}

export const gravarRegrasDaCarga = (
  transacao: TransacaoComContexto,
  empresaId: EmpresaId,
  regras: readonly RegraRecomendacao[],
) =>
  Effect.gen(function* () {
    const { contexto, autorizacao } = transacao;
    if (
      autorizacao.autenticar(autorizacao.capacidade) !== transacao ||
      "escopo" in contexto ||
      contexto.empresaId !== empresaId
    )
      return yield* new ContextoCargaRecomendacaoInvalido();

    for (const regra of regras)
      yield* transacao.consultas.insert(recomendacaoRegras).values({
        empresaId: contexto.empresaId,
        id: regra.id,
        ordem: regra.ordem,
        regra,
      });
  });

export const gravarPerfilDaCarga = (
  transacao: TransacaoComContexto,
  empresaId: EmpresaId,
  usuarioId: UsuarioId,
  perfil: PerfilAluno,
  respondidoEm: string,
) =>
  Effect.gen(function* () {
    const { contexto, autorizacao } = transacao;
    if (
      autorizacao.autenticar(autorizacao.capacidade) !== transacao ||
      "escopo" in contexto ||
      contexto.empresaId !== empresaId ||
      contexto.usuarioId !== usuarioId
    )
      return yield* new ContextoCargaRecomendacaoInvalido();

    yield* transacao.consultas.insert(recomendacaoPerfis).values({
      empresaId,
      usuarioId,
      perfil,
      respondidoEm,
    });
  });
