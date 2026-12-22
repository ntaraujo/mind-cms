import type {
  AulaId,
  AulaPublicadaProgresso,
  ContextoAutenticado,
  CursoId,
  CursoPublicadoProgresso,
  ProgressoAula,
} from "@mind/contrato";
import { Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import { segundosAssistidos } from "./dominio";
import { FalhaProgresso } from "./portas";
import { criarRepositorioProgresso } from "./repositorio";
import type { aulas, matriculas } from "./schema";

export interface OrigemAula {
  readonly cursoId: CursoId;
  readonly aula: AulaPublicadaProgresso;
}

export interface DependenciasLeituraProgresso {
  readonly abrirBanco: Effect.Effect<BancoComContexto>;
  readonly curso: (
    contexto: ContextoAutenticado,
    origem: CursoId | OrigemAula,
  ) => Effect.Effect<CursoPublicadoProgresso, FalhaProgresso>;
  readonly limiteVideo: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<number, FalhaProgresso>;
}

export const projetarAula = (
  aula: AulaPublicadaProgresso,
  registro: typeof aulas.$inferSelect | undefined,
  limite: number,
): ProgressoAula => {
  const situacao = registro === undefined ? "nao_iniciada" : registro.situacao;
  if (aula.tipo === "video") {
    return {
      tipo: "video",
      aulaId: aula.id,
      situacao,
      posicaoSegundos: registro === undefined ? 0 : registro.posicaoSegundos,
      fracaoAssistida:
        registro === undefined || aula.duracaoSegundos === null
          ? 0
          : Math.min(
              1,
              segundosAssistidos(registro.trechos) / aula.duracaoSegundos,
            ),
      fracaoParaConcluir: limite,
    };
  }
  return { tipo: aula.tipo, aulaId: aula.id, situacao };
};

export const criarLerAula =
  (
    abrirBanco: Effect.Effect<BancoComContexto>,
    aula: (
      contexto: ContextoAutenticado,
      aulaId: AulaId,
    ) => Effect.Effect<AulaPublicadaProgresso, FalhaProgresso>,
    limiteVideo: DependenciasLeituraProgresso["limiteVideo"],
  ) =>
  (contexto: ContextoAutenticado, aulaId: AulaId) =>
    Effect.scoped(
      Effect.gen(function* () {
        if (!contexto.papeis.includes("aluno")) {
          return yield* new FalhaProgresso({
            tipo: "sem_permissao",
            causa: new Error("A leitura pertence ao aluno"),
          });
        }
        const publicada = yield* aula(contexto, aulaId).pipe(
          Effect.timeout("5 seconds"),
        );
        const limite = yield* limiteVideo(contexto).pipe(
          Effect.timeout("5 seconds"),
        );
        const banco = yield* abrirBanco.pipe(Effect.timeout("5 seconds"));
        return yield* banco.executar(contexto, (transacao) =>
          Effect.gen(function* () {
            const registros = yield* criarRepositorioProgresso(
              transacao,
              contexto,
            ).listarAulas();
            return projetarAula(
              publicada,
              registros.find((registro) => registro.aulaId === aulaId),
              limite,
            );
          }),
        );
      }).pipe(
        Effect.mapError((causa) =>
          causa instanceof FalhaProgresso
            ? causa
            : new FalhaProgresso({ tipo: "interno", causa }),
        ),
      ),
    );

export const projetarCurso = (
  publicado: CursoPublicadoProgresso,
  matricula: typeof matriculas.$inferSelect | undefined,
  registros: readonly (typeof aulas.$inferSelect)[],
  limite: number,
) => {
  const progresso = publicado.aulas.map((aula) =>
    projetarAula(
      aula,
      registros.find((registro) => registro.aulaId === aula.id),
      limite,
    ),
  );
  const ultima = registros.reduce<Date | null>(
    (atual, registro) =>
      atual === null || registro.atualizadaEm > atual
        ? registro.atualizadaEm
        : atual,
    matricula === undefined ? null : matricula.criadaEm,
  );
  return {
    cursoId: publicado.id,
    jornadaId: publicado.jornadaId,
    matricula:
      matricula === undefined
        ? null
        : {
            cursoId: matricula.cursoId,
            matriculadoEm: matricula.criadaEm.toISOString(),
          },
    aulas: progresso,
    aulasConcluidas: progresso.filter((item) => item.situacao === "concluida")
      .length,
    totalAulas: progresso.length,
    ultimaAtividadeEm: ultima === null ? null : ultima.toISOString(),
  };
};

export const criarLerCurso =
  ({ abrirBanco, curso, limiteVideo }: DependenciasLeituraProgresso) =>
  (contexto: ContextoAutenticado, cursoId: CursoId) =>
    Effect.scoped(
      Effect.gen(function* () {
        if (!contexto.papeis.includes("aluno")) {
          return yield* new FalhaProgresso({
            tipo: "sem_permissao",
            causa: new Error("A leitura pertence ao aluno"),
          });
        }
        const publicado = yield* curso(contexto, cursoId).pipe(
          Effect.timeout("5 seconds"),
        );
        const limite = yield* limiteVideo(contexto).pipe(
          Effect.timeout("5 seconds"),
        );
        const banco = yield* abrirBanco.pipe(Effect.timeout("5 seconds"));
        return yield* banco.executar(contexto, (transacao) =>
          Effect.gen(function* () {
            const repo = criarRepositorioProgresso(transacao, contexto);
            const matriculas = yield* repo.listarMatriculas();
            const registros = (yield* repo.listarAulas()).filter(
              (registro) => registro.cursoId === cursoId,
            );
            const matricula = matriculas.find(
              (item) => item.cursoId === cursoId,
            );
            return projetarCurso(publicado, matricula, registros, limite);
          }),
        );
      }).pipe(
        Effect.mapError((causa) =>
          causa instanceof FalhaProgresso
            ? causa
            : new FalhaProgresso({ tipo: "interno", causa }),
        ),
      ),
    );
