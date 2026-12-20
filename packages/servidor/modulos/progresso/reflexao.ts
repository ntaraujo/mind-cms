import {
  eventoDominioIdSchema,
  reflexaoIdSchema,
  type AulaId,
  type ContextoAutenticado,
  type CursoId,
} from "@mind/contrato";
import { Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import { FalhaProgresso } from "./portas";
import { criarRepositorioProgresso } from "./repositorio";

export interface DependenciasReflexao {
  readonly abrirBanco: Effect.Effect<BancoComContexto>;
  readonly aula: (
    contexto: ContextoAutenticado,
    aulaId: AulaId,
  ) => Effect.Effect<
    { readonly cursoId: CursoId; readonly pergunta: string },
    FalhaProgresso
  >;
  readonly mascarar: (
    contexto: ContextoAutenticado,
    texto: string,
  ) => Effect.Effect<string, FalhaProgresso>;
}

export const criarEnviarReflexao =
  ({ abrirBanco, aula, mascarar }: DependenciasReflexao) =>
  (contexto: ContextoAutenticado, aulaId: AulaId, texto: string) =>
    Effect.scoped(
      Effect.gen(function* () {
        if (!contexto.papeis.includes("aluno")) {
          return yield* new FalhaProgresso({
            tipo: "sem_permissao",
            causa: new Error("Apenas alunos enviam reflexões"),
          });
        }
        const origem = yield* aula(contexto, aulaId).pipe(
          Effect.timeout("5 seconds"),
        );
        const textoMascarado = yield* mascarar(contexto, texto).pipe(
          Effect.timeout("5 seconds"),
        );
        const banco = yield* abrirBanco.pipe(Effect.timeout("5 seconds"));
        return yield* banco.executar(contexto, (transacao) =>
          Effect.gen(function* () {
            const agora = new Date();
            const id = reflexaoIdSchema.parse(crypto.randomUUID());
            const repo = criarRepositorioProgresso(transacao, contexto);
            yield* repo.inserirReflexao({
              id,
              empresaId: contexto.empresaId,
              usuarioId: contexto.usuarioId,
              aulaId,
              cursoId: origem.cursoId,
              pergunta: origem.pergunta,
              texto: textoMascarado,
              enviadaEm: agora,
            });
            yield* transacao.registrarEvento({
              id: eventoDominioIdSchema.parse(crypto.randomUUID()),
              tipo: "reflexao.enviada",
              versao: 1,
              empresa: contexto.empresaId,
              ocorridoEm: agora.toISOString(),
              payload: {
                usuarioId: contexto.usuarioId,
                reflexaoId: id,
                aulaId,
                cursoId: origem.cursoId,
              },
            });
            return {
              id,
              aulaId,
              cursoId: origem.cursoId,
              pergunta: origem.pergunta,
              texto: textoMascarado,
              enviadaEm: agora.toISOString(),
            };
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
