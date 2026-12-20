import type {
  AlvoPacoteAluno,
  IdentidadeServicoRecomendacao,
} from "@mind/contrato";
import { eq } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import { EmpresaNaoEncontrada } from "./operacoes";
import { pacotesContratados } from "./schema";

export type ConsultarVinculoAtivoParaPacote = (
  ator: IdentidadeServicoRecomendacao,
  alvo: AlvoPacoteAluno,
) => Effect.Effect<AlvoPacoteAluno | null, Error>;

export class VinculoInvalidoParaPacote extends Data.TaggedError(
  "VinculoInvalidoParaPacote",
)<{}> {}

/** A composição fornece a capacidade de Identidade; não aceita sessão ou papel. */
export const criarLeitorDoPacoteDoAlunoAtivo =
  (
    banco: BancoComContexto,
    ator: IdentidadeServicoRecomendacao,
    consultarVinculo: ConsultarVinculoAtivoParaPacote,
  ) =>
  (alvo: AlvoPacoteAluno) =>
    Effect.gen(function* () {
      const vinculo = yield* consultarVinculo(ator, alvo);
      if (
        vinculo === null ||
        vinculo.empresaId !== alvo.empresaId ||
        vinculo.usuarioId !== alvo.usuarioId
      )
        return yield* new VinculoInvalidoParaPacote();

      return yield* banco.executar(
        { empresaId: alvo.empresaId, usuarioId: ator.usuarioId },
        ({ consultas }) =>
          Effect.gen(function* () {
            const [pacote] = yield* consultas
              .select({
                jornadas: pacotesContratados.jornadas,
                cursos: pacotesContratados.cursos,
              })
              .from(pacotesContratados)
              .where(eq(pacotesContratados.empresaId, alvo.empresaId));

            if (pacote === undefined) return yield* new EmpresaNaoEncontrada();

            return pacote;
          }),
      );
    });
