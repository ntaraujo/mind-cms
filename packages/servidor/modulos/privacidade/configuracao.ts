import {
  chavePrazoTitularDias,
  prazosTitularPadrao,
  prazosTitularSchema,
} from "@mind/contrato";
import { Config, Effect, Option } from "effect";

export const configurarPrazosTitular = Effect.gen(function* () {
  const sobrescrita = yield* Config.option(Config.Int(chavePrazoTitularDias));
  if (Option.isNone(sobrescrita)) return prazosTitularPadrao;

  const dias = sobrescrita.value;
  const resultado = prazosTitularSchema.safeParse({
    copia: dias,
    correcao: dias,
    exclusao: dias,
    explicacao: dias,
  });
  if (!resultado.success) return yield* Effect.fail(resultado.error);
  return resultado.data;
});
