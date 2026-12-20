import type {
  AulaId,
  ContextoAutenticado,
  CursoId,
  TrechoAssistido,
} from "@mind/contrato";
import { Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import type { DependenciasLeituraProgresso } from "./leitura";
import {
  persistirAcaoAula,
  type AcaoAulaProgresso,
  type DependenciasConclusaoProgresso,
} from "./persistir-avanco";
import { FalhaProgresso } from "./portas";

export interface DependenciasAcoesProgresso {
  readonly abrirBanco: Effect.Effect<{
    readonly executarSerializable: BancoComContexto["executar"];
  }>;
  readonly origemAula: (
    contexto: ContextoAutenticado,
    aulaId: AulaId,
  ) => Effect.Effect<{ readonly cursoId: CursoId }, FalhaProgresso>;
  readonly curso: DependenciasLeituraProgresso["curso"];
  readonly limiteVideo: DependenciasLeituraProgresso["limiteVideo"];
  readonly conclusao: (
    contexto: ContextoAutenticado,
  ) => DependenciasConclusaoProgresso;
}

export const criarAcoesProgresso = ({
  abrirBanco,
  origemAula,
  curso,
  limiteVideo,
  conclusao,
}: DependenciasAcoesProgresso) => {
  const registrar = (
    contexto: ContextoAutenticado,
    aulaId: AulaId,
    acao: AcaoAulaProgresso,
  ) =>
    Effect.scoped(
      Effect.gen(function* () {
        if (!contexto.papeis.includes("aluno")) {
          return yield* new FalhaProgresso({
            tipo: "sem_permissao",
            causa: new Error("O avanço pertence ao aluno"),
          });
        }
        const origem = yield* origemAula(contexto, aulaId).pipe(
          Effect.timeout("5 seconds"),
        );
        const publicado = yield* curso(contexto, origem.cursoId).pipe(
          Effect.timeout("5 seconds"),
        );
        const limite = yield* limiteVideo(contexto).pipe(
          Effect.timeout("5 seconds"),
        );
        const banco = yield* abrirBanco.pipe(Effect.timeout("5 seconds"));
        return yield* banco.executarSerializable(contexto, (tx) =>
          persistirAcaoAula(
            tx,
            contexto,
            publicado,
            aulaId,
            acao,
            limite,
            conclusao(contexto),
          ),
        );
      }).pipe(
        Effect.mapError((causa) =>
          causa instanceof FalhaProgresso
            ? causa
            : new FalhaProgresso({ tipo: "interno", causa }),
        ),
      ),
    );

  return {
    concluirAulaTexto: (contexto: ContextoAutenticado, aulaId: AulaId) =>
      registrar(contexto, aulaId, { tipo: "texto" }),
    registrarAvancoVideo: (
      contexto: ContextoAutenticado,
      aulaId: AulaId,
      posicaoSegundos: number,
      trechos: readonly TrechoAssistido[],
    ) =>
      registrar(contexto, aulaId, { tipo: "video", posicaoSegundos, trechos }),
  };
};
