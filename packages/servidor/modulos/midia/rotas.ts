import { contrato, errosLeituraMidia, type EmpresaId } from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import { exigir, type criarDefinidores } from "../../src/rotas/contexto";
import type { criarServicoBanco } from "../../src/banco/servico";
import {
  confirmarEnvio,
  AutorizacaoCatalogoIndisponivel,
  MidiaJaConfirmada,
  MidiaNaoEncontrada,
  MetadadosMidiaInvalidos,
  pedirLeitura,
  pedirUpload,
  verificarGravacao,
  type ArmazenamentoMidia,
  type AutorizarCatalogo,
} from "./servico";

export interface DependenciasMidia {
  readonly abrirBanco: ReturnType<typeof criarServicoBanco>;
  readonly armazenamento: ArmazenamentoMidia;
  readonly autorizarCatalogo: AutorizarCatalogo;
}

export const criarRotasMidia = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  { abrirBanco, armazenamento, autorizarCatalogo }: DependenciasMidia,
  resolverEmpresa: (empresaId: EmpresaId) => Effect.Effect<boolean, Error>,
) => ({
  verificarGravacao: autenticada(contrato.midia.verificarGravacao).handler(
    ({ context, input, errors }) => {
      return Effect.runPromise(
        exigir(context.papeis.includes("plataforma"), () =>
          errors.SEM_PERMISSAO(),
        ).pipe(
          Effect.andThen(
            Effect.scoped(
              Effect.gen(function* () {
                if (!(yield* resolverEmpresa(input.empresaId)))
                  return yield* Effect.fail(errors.NAO_ENCONTRADO());
                const banco = yield* abrirBanco;
                return yield* verificarGravacao(
                  banco,
                  context.usuarioId,
                  input,
                ).pipe(
                  Effect.mapError((cause) =>
                    cause instanceof MidiaNaoEncontrada
                      ? errors.NAO_ENCONTRADO({ cause })
                      : new ORPCError("INTERNAL_SERVER_ERROR", { cause }),
                  ),
                );
              }),
            ).pipe(Effect.timeout("30 seconds")),
          ),
        ),
      );
    },
  ),
  pedirUrlUpload: autenticada(contrato.midia.pedirUrlUpload).handler(
    ({ context, input, errors }) => {
      return Effect.runPromise(
        exigir(context.papeis.includes("plataforma"), () =>
          errors.SEM_PERMISSAO(),
        ).pipe(
          Effect.andThen(
            pedirUpload(armazenamento, context, input).pipe(
              Effect.mapError(
                (cause) => new ORPCError("INTERNAL_SERVER_ERROR", { cause }),
              ),
            ),
          ),
        ),
      );
    },
  ),

  confirmarUpload: autenticada(contrato.midia.confirmarUpload).handler(
    ({ context, input, errors }) => {
      return Effect.runPromise(
        exigir(context.papeis.includes("plataforma"), () =>
          errors.SEM_PERMISSAO(),
        ).pipe(
          Effect.andThen(
            Effect.scoped(
              abrirBanco.pipe(
                Effect.flatMap((banco) =>
                  confirmarEnvio(banco, armazenamento, context, input),
                ),
                Effect.timeout("30 seconds"),
                Effect.mapError((cause) => {
                  if (cause instanceof MidiaNaoEncontrada) {
                    return errors.NAO_ENCONTRADO({ cause });
                  }
                  if (cause instanceof MidiaJaConfirmada) {
                    return errors.CONFLITO({ cause });
                  }
                  if (cause instanceof MetadadosMidiaInvalidos) {
                    return errors.ENTRADA_INVALIDA({ cause });
                  }
                  return new ORPCError("INTERNAL_SERVER_ERROR", { cause });
                }),
              ),
            ),
          ),
        ),
      );
    },
  ),

  pedirUrlLeitura: autenticada(contrato.midia.pedirUrlLeitura).handler(
    ({ context, input, errors }) => {
      return Effect.runPromise(
        exigir(!(context.papeis.length === 0), () =>
          errors.SEM_PERMISSAO(),
        ).pipe(
          Effect.andThen(
            Effect.scoped(
              abrirBanco.pipe(
                Effect.flatMap((banco) =>
                  pedirLeitura(
                    banco,
                    armazenamento,
                    context,
                    input,
                    autorizarCatalogo,
                  ),
                ),
                Effect.timeout("30 seconds"),
                Effect.mapError((cause) => {
                  if (cause instanceof AutorizacaoCatalogoIndisponivel) {
                    return new ORPCError("AUTORIZACAO_CATALOGO_INDISPONIVEL", {
                      ...errosLeituraMidia.AUTORIZACAO_CATALOGO_INDISPONIVEL,
                      defined: true,
                      cause,
                    });
                  }
                  if (cause instanceof MidiaNaoEncontrada) {
                    return errors.NAO_ENCONTRADO({ cause });
                  }
                  return new ORPCError("INTERNAL_SERVER_ERROR", { cause });
                }),
              ),
            ),
          ),
        ),
      );
    },
  ),
});
