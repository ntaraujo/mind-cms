import { createRouterClient } from "@orpc/server";
import type { Origem } from "@mind/contrato";
import { Effect } from "effect";

import { criarRotasConteudo } from "../../modulos/conteudo/rotas";
import { criarOperacoesProgresso } from "../../modulos/progresso/composicao";
import { criarRotasProgresso } from "../../modulos/progresso/rotas";
import type { FontesRecomendacao } from "../../modulos/recomendacao/projecao";
import { criarRotasRecomendacao } from "../../modulos/recomendacao/rotas";
import { criarDefinidores } from "./contexto";

const JANELA_LEMBRETE_MS = 10 * 24 * 60 * 60 * 1000;

export const criarFontesRecomendacaoComLembrete = (
  fontes: Omit<FontesRecomendacao, "lerLembreteTitular">,
  progresso: Parameters<typeof criarOperacoesProgresso>[0],
  conteudo: Parameters<typeof criarRotasConteudo>[1],
) =>
  ({
    ...fontes,
    lerLembreteTitular: (contexto) =>
      Effect.tryPromise({
        try: async () => {
          const definidores = criarDefinidores({
            autenticado: () => contexto,
            chaveApi: () => null,
            servico: () => null,
          });
          const clienteProgresso = createRouterClient(
            criarRotasProgresso(
              definidores,
              criarOperacoesProgresso(progresso),
            ),
          );
          const clienteConteudo = createRouterClient(
            criarRotasConteudo(definidores.autenticada, conteudo).conteudo,
          );
          const [dados, catalogo] = await Promise.all([
            clienteProgresso.paraRecomendacao(),
            clienteConteudo.catalogo(),
          ]);
          const visiveis = new Set(
            catalogo.jornadas.flatMap(({ cursos }) =>
              cursos.map(({ id }) => id),
            ),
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
                ? [{ ...aula, quando }]
                : [];
            })
            .sort((a, b) => b.quando - a.quando);
          const cursos = await Promise.all(
            [...new Set(candidatas.map(({ cursoId }) => cursoId))].map(
              (cursoId) => clienteConteudo.curso({ cursoId }),
            ),
          );
          const aulasVisiveis = new Set(
            cursos.flatMap(({ curso }) =>
              curso.modulos.flatMap(({ aulas }) => aulas.map(({ id }) => id)),
            ),
          );
          for (const candidata of candidatas) {
            if (!aulasVisiveis.has(candidata.aulaId)) continue;
            const { aula } = await clienteConteudo.aula({
              aulaId: candidata.aulaId,
            });
            const aplique = aula.blocos.find(
              (bloco) => bloco.tipo === "aplique",
            );
            if (aplique === undefined || aplique.tipo !== "aplique") continue;
            const paragrafo = aplique.conteudo.find(
              (no) => no.tipo === "paragrafo",
            );
            if (paragrafo === undefined || paragrafo.tipo !== "paragrafo")
              continue;
            const texto = paragrafo.trechos
              .map((trecho) => trecho.texto)
              .join("");
            const frase = texto.split(/(?<=[.!?])\s/u, 1).join("");
            return {
              aulaId: candidata.aulaId,
              cursoId: candidata.cursoId,
              acao: frase,
              origem: {
                camada: "padrao",
                definidaPor: "progresso do aluno",
                textoVisivel: null,
              } satisfies Origem,
            };
          }
          return null;
        },
        catch: (causa) =>
          causa instanceof Error
            ? causa
            : new Error("Falha ao ler o lembrete do titular", { cause: causa }),
      }),
  }) satisfies FontesRecomendacao;

export const criarRotasRecomendacaoComLembrete = (
  resolver: Parameters<typeof criarRotasRecomendacao>[0],
  dependencias: Omit<Parameters<typeof criarRotasRecomendacao>[1], "fontes">,
  fontes: Omit<FontesRecomendacao, "lerLembreteTitular">,
  progresso: Parameters<typeof criarOperacoesProgresso>[0],
  conteudo: Parameters<typeof criarRotasConteudo>[1],
) =>
  criarRotasRecomendacao(resolver, {
    ...dependencias,
    fontes: criarFontesRecomendacaoComLembrete(fontes, progresso, conteudo),
  });
