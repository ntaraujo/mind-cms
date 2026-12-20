import {
  atribuicoesParaRecomendacao,
  type AlvoConfiguracao,
  type CursoId,
  type EmpresaId,
  type EventoDominio,
  type IdentidadeServicoRecomendacao,
  type JornadaElegivelParaRecomendacao,
  type MinhaConfiguracao,
  type UsuarioId,
} from "@mind/contrato";
import { Effect, Result } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import { recalcularPrioridade } from "./recalculo";
import {
  gravarSinal,
  type EventoSinal,
  type RecorteAluno,
} from "./repositorio";

type EscopoRecalculo =
  | { readonly tipo: "aluno"; readonly alvo: RecorteAluno }
  | { readonly tipo: "configuracao"; readonly alvo: AlvoConfiguracao }
  | {
      readonly tipo: "agenda";
      readonly empresaId: EmpresaId;
      readonly jornadaId: JornadaElegivelParaRecomendacao["jornada"]["id"];
    };

type EstadoDosCursos = {
  readonly concluidos: ReadonlySet<CursoId>;
  readonly iniciados: ReadonlySet<CursoId>;
};

/** Portas internas, fornecidas pelo serviço, nunca pelo usuário ou pela fila. */
export interface FontesDoRecalculoPorEventos {
  readonly identidade: {
    readonly alunosAtivos: (
      ator: IdentidadeServicoRecomendacao,
      escopo: EscopoRecalculo,
    ) => Effect.Effect<readonly RecorteAluno[], Error>;
  };
  readonly configuracao: {
    readonly efetiva: (
      alvo: RecorteAluno,
    ) => Effect.Effect<
      Pick<MinhaConfiguracao, "obrigatorios" | "prioridades">,
      Error
    >;
  };
  readonly conteudo: {
    readonly catalogoElegivel: (
      alvo: RecorteAluno,
    ) => Effect.Effect<readonly JornadaElegivelParaRecomendacao[], Error>;
  };
  readonly progresso: {
    readonly situacaoDosCursos: (
      ator: IdentidadeServicoRecomendacao,
      alvo: RecorteAluno,
    ) => Effect.Effect<EstadoDosCursos, Error>;
  };
}

const classificacao = (evento: EventoDominio): EscopoRecalculo | null => {
  switch (evento.tipo) {
    case "sinal.recebido":
      if (evento.payload.sinal.tipo === "checkin-concluido") return null;
      return {
        tipo: "aluno",
        alvo: {
          empresaId: evento.empresa,
          usuarioId: evento.payload.usuarioId,
        },
      };
    case "matricula.criada":
    case "aula.concluida":
    case "curso.concluido":
    case "trilha.concluida":
      return {
        tipo: "aluno",
        alvo: {
          empresaId: evento.empresa,
          usuarioId: evento.payload.usuarioId,
        },
      };
    case "configuracao.alterada":
      return { tipo: "configuracao", alvo: evento.payload.alvo };
    case "evento.agendado":
      return {
        tipo: "agenda",
        empresaId: evento.empresa,
        jornadaId: evento.payload.jornadaId,
      };
    default:
      return null;
  }
};

const alunoNoEscopo = (escopo: EscopoRecalculo, aluno: RecorteAluno) => {
  switch (escopo.tipo) {
    case "aluno":
      return (
        escopo.alvo.empresaId === aluno.empresaId &&
        escopo.alvo.usuarioId === aluno.usuarioId
      );
    case "agenda":
      return escopo.empresaId === aluno.empresaId;
    case "configuracao":
      return (
        escopo.alvo.camada === "global" ||
        (escopo.alvo.empresaId === aluno.empresaId &&
          (escopo.alvo.camada !== "aluno" ||
            escopo.alvo.alunoId === aluno.usuarioId))
      );
  }
};

const alunoUnico = (alunos: readonly RecorteAluno[]) => {
  const vistos = new Map<EmpresaId, Set<UsuarioId>>();
  return alunos.filter(({ empresaId, usuarioId }) => {
    const daEmpresa = vistos.get(empresaId);
    if (daEmpresa === undefined) {
      vistos.set(empresaId, new Set([usuarioId]));
      return true;
    }
    if (daEmpresa.has(usuarioId)) return false;
    daEmpresa.add(usuarioId);
    return true;
  });
};

/**
 * Fronteira pós-commit. Uma falha é informada depois das demais tentativas,
 * sem desfazer o recibo dos outros consumidores. Nenhum Worker a instala aqui.
 */
export const criarRecalculoDepoisDoCommit =
  (
    banco: BancoComContexto,
    ator: IdentidadeServicoRecomendacao,
    fontes: FontesDoRecalculoPorEventos,
  ) =>
  (evento: EventoDominio): Effect.Effect<void, Error> =>
    Effect.gen(function* () {
      const escopo = classificacao(evento);
      if (escopo === null) return;
      const alunos = yield* fontes.identidade
        .alunosAtivos(ator, escopo)
        .pipe(Effect.timeout("10 seconds"), Effect.result);
      const causas: Error[] = [];
      const alvos: RecorteAluno[] = [];
      if (Result.isFailure(alunos)) {
        causas.push(alunos.failure);
      } else {
        for (const aluno of alunoUnico(alunos.success)) {
          if (alunoNoEscopo(escopo, aluno)) {
            alvos.push(aluno);
          } else {
            causas.push(
              new Error("Identidade retornou aluno fora do escopo do fato"),
            );
          }
        }
      }
      const empresas =
        evento.empresa === null
          ? yield* banco
              .registrarEmpresasDoRecalculoGlobal(
                evento,
                ator.usuarioId,
                alvos.map(({ empresaId }) => empresaId),
              )
              .pipe(Effect.timeout("10 seconds"))
          : [evento.empresa];
      const sinal: EventoSinal | null =
        evento.tipo === "sinal.recebido" ? evento : null;
      const resultados = yield* Effect.forEach(alvos, (aluno) =>
        banco
          .executarRecebimentoComSaida(
            { empresaId: aluno.empresaId, usuarioId: ator.usuarioId },
            evento,
            aluno.usuarioId,
            (tx) =>
              recalcularPrioridade(tx, aluno, () =>
                Effect.gen(function* () {
                  const [configuracao, jornadas, progresso] = yield* Effect.all(
                    [
                      fontes.configuracao.efetiva(aluno),
                      fontes.conteudo.catalogoElegivel(aluno),
                      fontes.progresso.situacaoDosCursos(ator, aluno),
                    ],
                  ).pipe(Effect.timeout("10 seconds"));
                  if (sinal !== null) yield* gravarSinal(tx, sinal);
                  return {
                    jornadas,
                    atribuicoes: atribuicoesParaRecomendacao(
                      configuracao,
                      jornadas.flatMap(({ cursos }) => cursos),
                    ),
                    ...progresso,
                  };
                }),
              ),
          )
          .pipe(Effect.timeout("20 seconds"), Effect.result),
      );
      const publicacoes = yield* Effect.forEach(empresas, (empresaId) =>
        banco
          .publicarSaidasDoRecebimento(
            { empresaId, usuarioId: ator.usuarioId },
            evento.id,
          )
          .pipe(Effect.timeout("20 seconds"), Effect.result),
      );
      for (const resultado of [...resultados, ...publicacoes]) {
        if (Result.isFailure(resultado)) causas.push(resultado.failure);
      }
      if (causas.length > 0)
        return yield* Effect.fail(
          new AggregateError(
            causas,
            "Falha ao recalcular prioridades após commit",
          ),
        );
    }).pipe(
      Effect.mapError(
        (causa) =>
          new Error("Falha no recálculo de Recomendação", { cause: causa }),
      ),
    );
