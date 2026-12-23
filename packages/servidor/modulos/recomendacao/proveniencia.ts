import {
  eventoDominioIdSchema,
  type ContextoAutenticado,
  type CursoId,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import {
  lerLembreteTitular,
  projetarRecomendacao,
  type FontesRecomendacao,
} from "./projecao";

export class AcessoProvenienciaNegado extends Data.TaggedError(
  "AcessoProvenienciaNegado",
) {}

const auditar = (
  tx: TransacaoComContexto,
  contexto: ContextoAutenticado,
  acao: "leitura_sensivel" | "acesso_negado",
) =>
  tx.registrarEvento({
    id: eventoDominioIdSchema.parse(crypto.randomUUID()),
    tipo: "auditoria.registro_solicitado",
    versao: 1,
    empresa: contexto.empresaId,
    ocorridoEm: new Date().toISOString(),
    payload: {
      usuarioId: contexto.usuarioId,
      acao,
      recurso: "recomendacao.proveniencia",
    },
  });

export const consultarProvenienciaAtualDoTitular = (
  banco: BancoComContexto,
  fontes: FontesRecomendacao,
  contexto: ContextoAutenticado,
  cursoId: CursoId,
) =>
  Effect.gen(function* () {
    const permitido = contexto.papeis.includes("aluno");
    yield* banco.executar(contexto, (tx) =>
      auditar(tx, contexto, permitido ? "leitura_sensivel" : "acesso_negado"),
    );
    if (!permitido) return yield* new AcessoProvenienciaNegado();
    // A leitura já foi registrada acima, antes da projeção.
    const projecao = yield* projetarRecomendacao(
      banco,
      fontes,
      contexto,
      contexto.usuarioId,
      () => Effect.void,
    );
    const lembreteReflexao = yield* lerLembreteTitular(fontes, contexto);
    const item = projecao.ordem.origens.find(
      (curso) => curso.cursoId === cursoId,
    );
    if (item === undefined) return null;
    const referencia = projecao.proveniencias.find(
      (entrada) => entrada.cursoId === cursoId,
    );
    return {
      inicio: { ...projecao.inicio, lembreteReflexao },
      ordem: projecao.ordem,
      item,
      proveniencia: referencia === undefined ? null : referencia,
    };
  });
