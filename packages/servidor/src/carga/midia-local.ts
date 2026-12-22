import type {
  ArquivoMidiaId,
  ContentType,
  ContextoAutenticado,
  EntradaCargaMidiaLocal,
} from "@mind/contrato";
import { Data, Effect, Redacted } from "effect";
import { registrarMidiasDemonstracao } from "../../modulos/midia/carga";
import { decodificarCredenciaisR2 } from "../../modulos/midia/r2";
import {
  assinarRequisicaoCarga,
  criarArmazenamentoR2Carga,
} from "../../modulos/midia/r2-carga";
import { chaveDoArquivo } from "../../modulos/midia/servico";
import type { BancoComContexto } from "../banco/servico";

/** MIDIA_UPLOAD fora do formato das credenciais do R2; a causa fica oculta. */
export class MidiaUploadInvalido extends Data.TaggedError(
  "MidiaUploadInvalido",
)<{
  readonly causa: Redacted.Redacted<
    Effect.Error<ReturnType<typeof decodificarCredenciaisR2>>
  >;
}> {
  override readonly message = "MIDIA_UPLOAD inválido";
}

const lerCredenciais = (credenciais: string) =>
  decodificarCredenciaisR2(credenciais).pipe(
    Effect.mapError(
      (causa) => new MidiaUploadInvalido({ causa: Redacted.make(causa) }),
    ),
  );

export const prepararEnvioMidiaLocal = (credenciais: string) =>
  Effect.gen(function* () {
    const s3 = yield* lerCredenciais(credenciais);
    return (id: ArquivoMidiaId, nome: string, tipo: ContentType) =>
      Effect.try(() => chaveDoArquivo(null, id, nome)).pipe(
        Effect.flatMap((chave) =>
          assinarRequisicaoCarga(s3, chave, "PUT", { "content-type": tipo }),
        ),
        Effect.timeout("10 seconds"),
      );
  });

export const prepararArmazenamentoMidiaLocal = (credenciais: string) =>
  lerCredenciais(credenciais).pipe(Effect.map(criarArmazenamentoR2Carga));

export const criarComposicaoCargaMidiaLocal =
  (
    banco: BancoComContexto,
    armazenamento: ReturnType<typeof criarArmazenamentoR2Carga>,
    plataforma: ContextoAutenticado,
  ) =>
  (arquivos: EntradaCargaMidiaLocal) =>
    registrarMidiasDemonstracao(banco, armazenamento, plataforma, arquivos);
