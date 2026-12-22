import {
  marcaAuditoria,
  conteudoFatoServicoContrato,
  FalhaNegacaoAuditada,
  type ClienteContrato,
  type ContextoInicialServico,
  type ContextoServico,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { AcervoMock } from "./conteudo-dados";
import type { Definidores } from "./contexto";
import { acaoDoAplique } from "./dados/catalogo";

export const criarRotasConteudoPorFatoMock = (
  { comServico }: Pick<Definidores, "comServico">,
  acervo: AcervoMock,
  criarClientePacote: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["empresas"]["pacoteVigentePorFato"],
  autenticar: (capacidade: object) => ContextoServico | null,
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
) => {
  const negarAcesso = (
    { capacidadeServico }: ContextoInicialServico,
    recurso: `conteudoFatoServico.${keyof typeof conteudoFatoServicoContrato}`,
    negacao: FalhaNegacaoAuditada["negacao"],
  ) =>
    Effect.tryPromise({
      try: () =>
        criarClienteAuditoria({ capacidadeServico })({
          acao: "acesso_negado",
          recurso,
        }),
      catch: (cause) =>
        new ORPCError("INTERNAL_SERVER_ERROR", {
          cause: new FalhaNegacaoAuditada(
            negacao,
            new ORPCError("FALHA_AUDITORIA_LOCAL", { cause }),
          ),
        }),
    }).pipe(Effect.andThen(Effect.fail(negacao)));
  // Fronteira com o cliente oRPC do pacote: a falha sobe com a causa.
  const lerPacote = (
    capacidadeServico: ContextoInicialServico["capacidadeServico"],
    signal: AbortSignal | undefined,
  ) =>
    Effect.tryPromise({
      try: () =>
        criarClientePacote({ capacidadeServico })(
          undefined,
          signal === undefined ? {} : { signal },
        ),
      catch: (causa) => causa,
    });
  return {
    presenca: comServico(conteudoFatoServicoContrato.presenca).handler(
      ({ context, errors, signal }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const negar = () =>
              negarAcesso(
                context,
                conteudoFatoServicoContrato.presenca[marcaAuditoria].recurso,
                errors.SEM_PERMISSAO(),
              );
            if (
              context.servico !== "progresso" ||
              context.fato.tipo !== "presenca.registrada"
            )
              return yield* negar();
            const pacote = yield* lerPacote(context.capacidadeServico, signal);
            const capacidade = context.capacidadeServico;
            if (capacidade === null || autenticar(capacidade) === null)
              return yield* negar();
            const curso = acervo.catalogo.cursos.get(
              context.fato.payload.cursoId,
            );
            if (
              curso === undefined ||
              (!pacote.cursos.includes(curso.base.id) &&
                !pacote.jornadas.includes(curso.base.jornadaId))
            )
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            const jornada = acervo.jornadas.get(curso.base.jornadaId);
            if (jornada === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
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
          }),
        ),
    ),
    lembretePorConclusao: comServico(
      conteudoFatoServicoContrato.lembretePorConclusao,
    ).handler(({ context, errors, signal }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const negar = () =>
            negarAcesso(
              context,
              conteudoFatoServicoContrato.lembretePorConclusao[marcaAuditoria]
                .recurso,
              errors.SEM_PERMISSAO(),
            );
          if (
            context.servico !== "notificacoes" ||
            context.fato.tipo !== "aula.concluida"
          )
            return yield* negar();
          const pacote = yield* lerPacote(context.capacidadeServico, signal);
          const capacidade = context.capacidadeServico;
          if (capacidade === null || autenticar(capacidade) === null)
            return yield* negar();
          const aula = acervo.catalogo.aulas.get(context.fato.payload.aulaId);
          if (aula === undefined)
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          const curso = acervo.catalogo.cursos.get(aula.cursoId);
          if (
            curso === undefined ||
            (!pacote.cursos.includes(curso.base.id) &&
              !pacote.jornadas.includes(curso.base.jornadaId))
          )
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          const acao = acaoDoAplique(aula);
          return acao === null ? null : { titulo: aula.publicada.titulo, acao };
        }),
      ),
    ),
    catalogo: comServico(conteudoFatoServicoContrato.catalogo).handler(
      ({ context, errors, signal }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const negar = () =>
              negarAcesso(
                context,
                conteudoFatoServicoContrato.catalogo[marcaAuditoria].recurso,
                errors.SEM_PERMISSAO(),
              );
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
              return yield* negar();
            const pacote = yield* lerPacote(context.capacidadeServico, signal);
            const capacidade = context.capacidadeServico;
            if (capacidade === null || autenticar(capacidade) === null)
              return yield* negar();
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
                return resumos.length === 0
                  ? []
                  : [{ jornada, cursos: resumos }];
              }),
            };
          }),
        ),
    ),
  };
};
