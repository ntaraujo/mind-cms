import type {
  EmpresaId,
  JornadaElegivelParaRecomendacao,
  JornadaId,
  PacoteContratado,
  UsuarioId,
} from "@mind/contrato";
import { Data, Effect } from "effect";
import type { BancoComContexto } from "../../src/banco/servico";
import {
  lerLinhasDoCatalogoPublicado,
  prepararEscopoConteudo,
} from "./leitura";

type AlvoCatalogo = {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
};

type FontesCatalogoElegivel = {
  readonly consultarVinculoAtivo: (
    alvo: AlvoCatalogo,
  ) => Effect.Effect<AlvoCatalogo | null, Error>;
  readonly pacoteContratado: (
    empresaId: EmpresaId,
  ) => Effect.Effect<PacoteContratado, Error>;
};

export class VinculoInvalidoParaCatalogo extends Data.TaggedError(
  "VinculoInvalidoParaCatalogo",
)<{}> {}

/** Capacidade interna do dono Conteúdo; a composição fornece Identidade e Empresas. */
export const criarLeitorDoCatalogoElegivel =
  (banco: BancoComContexto, fontes: FontesCatalogoElegivel) =>
  (alvo: AlvoCatalogo) =>
    Effect.gen(function* () {
      const vinculo = yield* fontes.consultarVinculoAtivo(alvo);
      if (
        vinculo === null ||
        vinculo.empresaId !== alvo.empresaId ||
        vinculo.usuarioId !== alvo.usuarioId
      )
        return yield* new VinculoInvalidoParaCatalogo();

      const pacote = yield* fontes.pacoteContratado(alvo.empresaId);
      return yield* banco.executar(
        { empresaId: alvo.empresaId, usuarioId: null },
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
