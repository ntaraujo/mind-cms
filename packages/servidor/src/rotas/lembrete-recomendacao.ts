import type { Origem } from "@mind/contrato";
import { createRouterClient } from "@orpc/server";
import { Effect } from "effect";

import type { criarRotasConteudo } from "../../modulos/conteudo/rotas";
import type { criarRotasProgresso } from "../../modulos/progresso/rotas";
import type { FontesRecomendacao } from "../../modulos/recomendacao/projecao";

const JANELA_LEMBRETE_MS = 10 * 24 * 60 * 60 * 1000;

export const criarLembreteTitular = (
  rotasProgresso: ReturnType<typeof criarRotasProgresso>,
  rotasConteudo: ReturnType<typeof criarRotasConteudo>["conteudo"],
) => {
  const progresso = createRouterClient(rotasProgresso, {
    context: { capacidadeServico: null },
  });
  const conteudo = createRouterClient(rotasConteudo, {
    context: { capacidadeServico: null },
  });

  /** Fronteira com os clientes oRPC (Promise): a falha sobe com a causa. */
  const chamar = <A>(chamada: (signal: AbortSignal) => Promise<A>) =>
    Effect.tryPromise(chamada);

  const ler: FontesRecomendacao["lerLembreteTitular"] = () =>
    Effect.gen(function* () {
      const dados = yield* chamar((signal) =>
        progresso.paraRecomendacao(undefined, { signal }),
      );
      const reflexoes = new Set(dados.aulasComReflexao);
      const agora = Date.now();
      const candidatas = dados.aulas
        .flatMap((aula) => {
          if (
            aula.concluidaEm === null ||
            reflexoes.has(aula.aulaId)
          ) {
            return [];
          }
          const quando = Date.parse(aula.concluidaEm);
          return agora - quando <= JANELA_LEMBRETE_MS
            ? [{ aulaId: aula.aulaId, quando }]
            : [];
        })
        .sort((a, b) => b.quando - a.quando);
      if (candidatas.length === 0) return null;
      const atividades = yield* chamar((signal) =>
        conteudo.atividades(
          { aulasIds: candidatas.map(({ aulaId }) => aulaId) },
          { signal },
        ),
      );
      const aulasVisiveis = new Map(
        atividades.map((atividade) => [atividade.aulaId, atividade]),
      );
      for (const candidata of candidatas) {
        const aula = aulasVisiveis.get(candidata.aulaId);
        if (aula === undefined || aula.paragrafoAplicacao === null) continue;
        const lembrete: Effect.Success<
          ReturnType<FontesRecomendacao["lerLembreteTitular"]>
        > = {
          aulaId: candidata.aulaId,
          cursoId: aula.cursoId,
          acao: aula.paragrafoAplicacao.split(/(?<=[.!?])\s/u, 1).join(""),
          origem: {
            camada: "padrao",
            definidaPor: "progresso do aluno",
            textoVisivel: null,
          } satisfies Origem,
        };
        return lembrete;
      }
      return null;
    });

  return ler;
};
