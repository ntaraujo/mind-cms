import {
  eventoEncerrado,
  eventoNoPacote,
  projetarFontesRecomendacao,
  type ClienteContrato,
  type ContextoAutenticado,
  type LerAtribuicoesRecomendacao,
  type Origem,
  type UsuarioId,
} from "@mind/contrato";
import { createRouterClient } from "@orpc/server";
import { Effect } from "effect";

import type { criarRotasConteudo } from "../../modulos/conteudo/rotas";
import type { criarRotasAoVivo } from "../../modulos/eventos-ao-vivo/rotas";
import type { rotasIdentidade } from "../../modulos/identidade/rotas";
import type { criarFonteConfiguracaoRecomendacao } from "./configuracao-recomendacao";
import type { criarLembreteTitular } from "./lembrete-recomendacao";
import type { criarFonteProgressoRecomendacao } from "./progresso-recomendacao";

export const criarLeiturasRecomendacao = (
  rotas: {
    readonly conteudo: ReturnType<typeof criarRotasConteudo>["conteudo"];
    readonly eventos: ReturnType<typeof criarRotasAoVivo>;
    readonly identidade: Pick<
      ReturnType<typeof rotasIdentidade>,
      "alunoPertenceAMinhaEmpresa"
    >;
  },
  configuracao: ReturnType<typeof criarFonteConfiguracaoRecomendacao>,
  progresso: ReturnType<typeof criarFonteProgressoRecomendacao>,
  lerLembreteTitular: ReturnType<typeof criarLembreteTitular>,
  lerAtribuicoes: LerAtribuicoesRecomendacao,
  empresas: Pick<ClienteContrato["empresas"], "configuracao">,
) => {
  const conteudo = createRouterClient(rotas.conteudo, {
    context: { capacidadeServico: null },
  });
  const eventos = createRouterClient(rotas.eventos, {
    context: { capacidadeServico: null },
  });
  const identidade = createRouterClient(rotas.identidade, {
    context: { capacidadeServico: null },
  });

  /** O que a decisão lê: catálogo, atribuições e progresso do aluno. */
  const lerBase = (contexto: ContextoAutenticado, usuarioId: UsuarioId) =>
    Effect.gen(function* () {
      const titular =
        contexto.usuarioId === usuarioId && contexto.papeis.includes("aluno");
      const { catalogo, atribuicoes, dados } = yield* Effect.all({
        catalogo: Effect.tryPromise((signal) =>
          conteudo.catalogo(undefined, { signal }),
        ),
        atribuicoes: titular
          ? lerAtribuicoes(contexto)
          : configuracao.administrativa(usuarioId),
        dados: titular
          ? progresso.titular()
          : progresso.administrativa(usuarioId).pipe(
              Effect.map(({ cursos, aulas }) => ({
                matriculas: cursos,
                aulas,
              })),
            ),
      });
      const fontes = projetarFontesRecomendacao(
        catalogo.jornadas,
        atribuicoes,
        dados.matriculas,
      );
      return { fontes, aulas: dados.aulas };
    });

  const ler = (contexto: ContextoAutenticado, usuarioId: UsuarioId) =>
    Effect.gen(function* () {
      const { base, proximoEvento } = yield* Effect.all({
        base: lerBase(contexto, usuarioId),
        proximoEvento: Effect.gen(function* () {
          const agora = Date.now();
          const agenda = yield* Effect.tryPromise((signal) =>
            eventos.agenda({}, { signal }),
          );
          const pacoteGlobal = contexto.papeis.includes("plataforma")
            ? (yield* Effect.tryPromise((signal) =>
                empresas.configuracao(undefined, { signal }),
              )).pacote
            : null;
          const candidatos = agenda
            .filter((evento) => !eventoEncerrado(evento, agora))
            .sort(
              (a, b) =>
                Date.parse(a.inicio) - Date.parse(b.inicio) ||
                a.id.localeCompare(b.id),
            );
          // Na visão da plataforma, o pacote da empresa decide pelo detalhe
          // de cada encontro: a agenda detalhada traz todos num pedido só.
          const noPacote =
            pacoteGlobal === null
              ? null
              : new Set(
                  (yield* Effect.tryPromise((signal) =>
                    eventos.agendaDetalhada({}, { signal }),
                  ))
                    .filter((detalhe) =>
                      eventoNoPacote(pacoteGlobal, detalhe, detalhe.sessoes),
                    )
                    .map(({ id }) => id),
                );
          for (const evento of candidatos) {
            if (noPacote !== null && !noPacote.has(evento.id)) continue;
            const proximo = {
              evento,
              origem: {
                camada: "padrao",
                definidaPor: "primeiro evento elegível da agenda",
                textoVisivel: null,
              } satisfies Origem,
            };
            return proximo;
          }
          return null;
        }),
      });
      const { fontes, aulas } = base;
      const { cursos, concluidos } = fontes;
      const visiveis = new Set(cursos.map(({ cursoId }) => cursoId));
      const atividades = aulas.filter(
        ({ cursoId }) => visiveis.has(cursoId) && !concluidos.has(cursoId),
      );
      const cursosRecentes = [
        ...new Set(
          [...atividades]
            .sort((a, b) => b.atualizadaEm.localeCompare(a.atualizadaEm))
            .map(({ cursoId }) => cursoId),
        ),
      ];
      const situacoes = new Map(
        atividades.map(({ aulaId, situacao }) => [aulaId, situacao]),
      );
      const continuar = yield* Effect.gen(function* () {
        for (const cursoId of cursosRecentes) {
          const { curso } = yield* Effect.tryPromise((signal) =>
            conteudo.curso({ cursoId }, { signal }),
          );
          const publicadas = curso.modulos.flatMap(({ aulas }) => aulas);
          const [parcial] = atividades
            .filter(
              (item) =>
                item.cursoId === cursoId &&
                item.situacao === "em_andamento" &&
                publicadas.some(({ id }) => id === item.aulaId),
            )
            .sort((a, b) => b.atualizadaEm.localeCompare(a.atualizadaEm));
          const aulaId =
            parcial === undefined
              ? publicadas.find(({ id }) => situacoes.get(id) !== "concluida")
                  ?.id
              : parcial.aulaId;
          if (aulaId !== undefined)
            return {
              aulaId,
              cursoId,
              origem: {
                camada: "padrao",
                definidaPor: "progresso do aluno",
                textoVisivel: null,
              } satisfies Origem,
            };
        }
        return null;
      });
      return {
        ...fontes,
        continuar,
        proximoEvento,
      };
    });
  return {
    ler,
    lerDecisao: (contexto: ContextoAutenticado, usuarioId: UsuarioId) =>
      lerBase(contexto, usuarioId).pipe(Effect.map(({ fontes }) => fontes)),
    alunoAtivo: (usuarioId: UsuarioId) =>
      Effect.tryPromise((signal) =>
        identidade.alunoPertenceAMinhaEmpresa({ usuarioId }, { signal }),
      ),
    lerLembreteTitular,
  };
};
