import type {
  AlvoPacoteAluno,
  IdentidadeServicoRecomendacao,
  JornadaElegivelParaRecomendacao,
  JornadaId,
  PacoteContratado,
} from "@mind/contrato";
import { Effect } from "effect";
import type { BancoComContexto } from "../../src/banco/servico";
import {
  lerLinhasDoCatalogoPublicado,
  prepararEscopoConteudo,
} from "./leitura";

/** Capacidade interna do dono Conteúdo; Empresas fornece o pacote do aluno já autorizado. */
export const criarLeitorDoCatalogoElegivel =
  (
    banco: BancoComContexto,
    ator: IdentidadeServicoRecomendacao,
    pacoteDoAluno: (
      alvo: AlvoPacoteAluno,
    ) => Effect.Effect<PacoteContratado, Error>,
  ) =>
  (alvo: AlvoPacoteAluno) =>
    Effect.gen(function* () {
      const pacote = yield* pacoteDoAluno(alvo);
      return yield* banco.executar(
        { empresaId: alvo.empresaId, usuarioId: ator.usuarioId },
        (tx) =>
          Effect.gen(function* () {
            yield* prepararEscopoConteudo(tx, false, pacote);
            const publicadas = yield* lerLinhasDoCatalogoPublicado(tx, null);
            const porJornada = new Map<
              JornadaId,
              {
                jornada: JornadaElegivelParaRecomendacao["jornada"];
                cursos: JornadaElegivelParaRecomendacao["cursos"][number][];
              }
            >();
            const cursosLidos = new Set<
              JornadaElegivelParaRecomendacao["cursos"][number]["id"]
            >();
            for (const { jornada, curso } of publicadas) {
              if (cursosLidos.has(curso.id)) continue;
              cursosLidos.add(curso.id);
              const resumo = { id: curso.id, jornadaId: curso.jornadaId };
              const grupo = porJornada.get(jornada.id);
              if (grupo === undefined) {
                porJornada.set(jornada.id, {
                  jornada: { id: jornada.id, pilar: jornada.dados.pilar },
                  cursos: [resumo],
                });
              } else {
                grupo.cursos.push(resumo);
              }
            }
            return [
              ...porJornada.values(),
            ] satisfies readonly JornadaElegivelParaRecomendacao[];
          }),
      );
    });
