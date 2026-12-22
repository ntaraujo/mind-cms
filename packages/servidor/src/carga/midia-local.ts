import type {
  ArquivoMidiaId,
  ContextoAutenticado,
  EntradaCargaMidiaLocal,
} from "@mind/contrato";
import { Data, Effect, Redacted } from "effect";
import { registrarMidiasDemonstracao } from "../../modulos/midia/carga";
import { decodificarCredenciaisR2 } from "../../modulos/midia/r2";
import { criarArmazenamentoR2Carga } from "../../modulos/midia/r2-carga";
import { chaveDoArquivo } from "../../modulos/midia/servico";
import type { BancoComContexto } from "../banco/servico";

/** MIDIA_UPLOAD fora do formato das credenciais do R2; a causa fica oculta. */
export class MidiaUploadInvalido extends Data.TaggedError(
  "MidiaUploadInvalido",
)<{ readonly causa: Redacted.Redacted<unknown> }> {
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
    const { endpoint, bucketName, region, accessKeyId, secretAccessKey } =
      yield* lerCredenciais(credenciais);
    const r2 = yield* Effect.try({
      try: () =>
        new Bun.S3Client({
          endpoint: endpoint.href,
          bucket: bucketName,
          region,
          accessKeyId,
          secretAccessKey,
        }),
      catch: (causa) => new MidiaUploadInvalido({ causa: Redacted.make(causa) }),
    });
    return (id: ArquivoMidiaId, nome: string) =>
      Effect.try(() =>
        r2.presign(chaveDoArquivo(null, id, nome), {
          method: "PUT",
          expiresIn: 900,
        }),
      );
  });

export const prepararArmazenamentoMidiaLocal = (credenciais: string) =>
  lerCredenciais(credenciais).pipe(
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
