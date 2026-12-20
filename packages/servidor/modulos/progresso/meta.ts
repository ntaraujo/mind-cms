import type { ContextoAutenticado } from "@mind/contrato";
import { Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import { projetarSemana } from "./dominio";
import { FalhaProgresso } from "./portas";
import { criarRepositorioProgresso } from "./repositorio";

export const criarDefinirMetaSemanal =
  (abrirBanco: Effect.Effect<BancoComContexto>) =>
  (contexto: ContextoAutenticado, aulasPorSemana: number) =>
    Effect.scoped(
      Effect.gen(function* () {
        if (!contexto.papeis.includes("aluno")) {
          return yield* new FalhaProgresso({
            tipo: "sem_permissao",
            causa: new Error("Apenas alunos escolhem a própria meta"),
          });
        }
        const banco = yield* abrirBanco.pipe(Effect.timeout("5 seconds"));
        return yield* banco.executar(contexto, (transacao) =>
          Effect.gen(function* () {
            const repo = criarRepositorioProgresso(transacao, contexto);
            const agora = new Date();
            yield* repo.gravarMeta({
              empresaId: contexto.empresaId,
              usuarioId: contexto.usuarioId,
              aulasPorSemana,
              atualizadaEm: agora,
            });
            const registros = yield* repo.listarAulas();
            const conclusoes = registros.flatMap(({ concluidaEm }) =>
              concluidaEm === null ? [] : [concluidaEm],
            );
            return projetarSemana(
              agora,
              { aulasPorSemana, origem: "aluno" },
              conclusoes,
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
