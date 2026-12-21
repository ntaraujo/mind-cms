import {
  conteudoFatoServicoContrato,
  type ClienteContrato,
  type ContextoInicialServico,
  type ContextoServico,
} from "@mind/contrato";

import type { AcervoMock } from "./conteudo-dados";
import type { Definidores } from "./contexto";
import { acaoDoAplique } from "./dados/catalogo";

export const criarRotasConteudoPorFatoMock = (
  { comServico }: Definidores,
  acervo: AcervoMock,
  criarClientePacote: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["empresas"]["pacoteVigentePorFato"],
  autenticar: (capacidade: object) => ContextoServico | null,
) => ({
  presenca: comServico(conteudoFatoServicoContrato.presenca).handler(
    async ({ context, errors, signal }) => {
      if (
        context.servico !== "progresso" ||
        context.fato.tipo !== "presenca.registrada"
      )
        throw errors.SEM_PERMISSAO();
      const pacote = await criarClientePacote({
        capacidadeServico: context.capacidadeServico,
      })(undefined, signal === undefined ? {} : { signal });
      const curso = acervo.catalogo.cursos.get(context.fato.payload.cursoId);
      if (
        curso === undefined ||
        (!pacote.cursos.includes(curso.base.id) &&
          !pacote.jornadas.includes(curso.base.jornadaId))
      )
        throw errors.NAO_ENCONTRADO();
      const jornada = acervo.jornadas.get(curso.base.jornadaId);
      if (jornada === undefined) throw errors.NAO_ENCONTRADO();
      return {
        curso: {
          id: curso.base.id,
          jornadaId: curso.base.jornadaId,
          titulo: curso.base.titulo,
          aulas: curso.aulas.map(({ publicada }) => {
            const { id, tipo, duracaoMinutos } = publicada;
            if (tipo !== "video") return { id, tipo, duracaoMinutos };
            const videos = publicada.blocos.filter(
              (bloco) => bloco.tipo === "video",
            );
            return {
              id,
              tipo,
              duracaoMinutos,
              duracaoSegundos:
                videos.length === 0
                  ? null
                  : videos.reduce(
                      (total, video) => total + video.duracaoSegundos,
                      0,
                    ),
            };
          }),
        },
        jornada: {
          id: jornada.id,
          titulo: `Jornada ${jornada.nome}`,
          cursos: acervo.cursosPublicadosDaJornada(pacote, jornada.id),
        },
      };
    },
  ),
  lembretePorConclusao: comServico(
    conteudoFatoServicoContrato.lembretePorConclusao,
  ).handler(async ({ context, errors, signal }) => {
    if (
      context.servico !== "notificacoes" ||
      context.fato.tipo !== "aula.concluida"
    )
      throw errors.SEM_PERMISSAO();
    const pacote = await criarClientePacote({
      capacidadeServico: context.capacidadeServico,
    })(undefined, signal === undefined ? {} : { signal });
    const capacidade = context.capacidadeServico;
    if (capacidade === null || autenticar(capacidade) === null)
      throw errors.SEM_PERMISSAO();
    const aula = acervo.catalogo.aulas.get(context.fato.payload.aulaId);
    if (aula === undefined) throw errors.NAO_ENCONTRADO();
    const curso = acervo.catalogo.cursos.get(aula.cursoId);
    if (
      curso === undefined ||
      (!pacote.cursos.includes(curso.base.id) &&
        !pacote.jornadas.includes(curso.base.jornadaId))
    )
      throw errors.NAO_ENCONTRADO();
    const acao = acaoDoAplique(aula);
    return acao === null ? null : { titulo: aula.publicada.titulo, acao };
  }),
  catalogo: comServico(conteudoFatoServicoContrato.catalogo).handler(
    async ({ context, errors, signal }) => {
      if (
        context.servico !== "recomendacao" ||
        ![
          "matricula.criada",
          "aula.concluida",
          "curso.concluido",
          "trilha.concluida",
          "sinal.recebido",
        ].includes(context.fato.tipo)
      )
        throw errors.SEM_PERMISSAO();
      const pacote = await criarClientePacote({
        capacidadeServico: context.capacidadeServico,
      })(undefined, signal === undefined ? {} : { signal });
      const cursos = [...acervo.catalogo.cursos.values()].filter(
        ({ base }) =>
          pacote.cursos.includes(base.id) ||
          pacote.jornadas.includes(base.jornadaId),
      );
      return {
        jornadas: acervo.catalogo.jornadas.flatMap((jornada) => {
          const resumos = cursos
            .filter(({ base }) => base.jornadaId === jornada.id)
            .map(({ base }) => {
              const { descricao, objetivos, modulos, ...resumo } = base;
              return { ...resumo, encontro: null };
            });
          return resumos.length === 0 ? [] : [{ jornada, cursos: resumos }];
        }),
      };
    },
  ),
});
