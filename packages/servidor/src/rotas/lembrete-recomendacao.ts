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
      const [dados, catalogo] = yield* Effect.all(
        [
          chamar((signal) => progresso.paraRecomendacao(undefined, { signal })),
          chamar((signal) => conteudo.catalogo(undefined, { signal })),
        ],
        { concurrency: 2 },
      );
      const visiveis = new Set(
        catalogo.jornadas.flatMap(({ cursos }) => cursos.map(({ id }) => id)),
      );
      const reflexoes = new Set(dados.aulasComReflexao);
      const agora = Date.now();
      const candidatas = dados.aulas
        .flatMap((aula) => {
          if (
            aula.concluidaEm === null ||
            !visiveis.has(aula.cursoId) ||
            reflexoes.has(aula.aulaId)
          ) {
            return [];
          }
          const quando = Date.parse(aula.concluidaEm);
          return agora - quando <= JANELA_LEMBRETE_MS
            ? [{ aulaId: aula.aulaId, cursoId: aula.cursoId, quando }]
            : [];
        })
        .sort((a, b) => b.quando - a.quando);
      const cursos = yield* Effect.forEach(
        [...new Set(candidatas.map(({ cursoId }) => cursoId))],
        (cursoId) =>
          chamar((signal) => conteudo.curso({ cursoId }, { signal })),
        { concurrency: "unbounded" },
      );
      const aulasVisiveis = new Set(
        cursos.flatMap(({ curso }) =>
          curso.modulos.flatMap(({ aulas }) => aulas.map(({ id }) => id)),
        ),
      );
      for (const candidata of candidatas) {
        if (!aulasVisiveis.has(candidata.aulaId)) continue;
        const { aula } = yield* chamar((signal) =>
          conteudo.aula({ aulaId: candidata.aulaId }, { signal }),
        );
        const aplique = aula.blocos.find((bloco) => bloco.tipo === "aplique");
        if (aplique === undefined || aplique.tipo !== "aplique") continue;
        const paragrafo = aplique.conteudo.find(
          (no) => no.tipo === "paragrafo",
        );
        if (paragrafo === undefined || paragrafo.tipo !== "paragrafo") continue;
        const texto = paragrafo.trechos.map((trecho) => trecho.texto).join("");
        const lembrete: Effect.Success<
          ReturnType<FontesRecomendacao["lerLembreteTitular"]>
        > = {
          aulaId: candidata.aulaId,
          cursoId: candidata.cursoId,
          acao: texto.split(/(?<=[.!?])\s/u, 1).join(""),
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
