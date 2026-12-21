import type {
  ContextoAutenticado,
  EntradaCargaMidiaLocal,
} from "@mind/contrato";
import { Data, Effect, Redacted } from "effect";
import { registrarMidiasDemonstracao } from "../../modulos/midia/carga";
import { decodificarCredenciaisR2 } from "../../modulos/midia/r2";
import { criarArmazenamentoR2Carga } from "../../modulos/midia/r2-carga";
import type { BancoComContexto } from "../banco/servico";

/** MIDIA_UPLOAD fora do formato das credenciais do R2; a causa fica oculta. */
export class MidiaUploadInvalido extends Data.TaggedError(
  "MidiaUploadInvalido",
)<{ readonly causa: Redacted.Redacted<unknown> }> {}

export const prepararArmazenamentoMidiaLocal = (credenciais: string) =>
  decodificarCredenciaisR2(credenciais).pipe(
    Effect.mapError(
      (causa) => new MidiaUploadInvalido({ causa: Redacted.make(causa) }),
    ),
    Effect.as(criarArmazenamentoR2Carga(credenciais)),
  );

export const criarComposicaoCargaMidiaLocal =
  (
    banco: BancoComContexto,
    armazenamento: ReturnType<typeof criarArmazenamentoR2Carga>,
    plataforma: ContextoAutenticado,
  ) =>
  (arquivos: EntradaCargaMidiaLocal) =>
    registrarMidiasDemonstracao(banco, armazenamento, plataforma, arquivos);
