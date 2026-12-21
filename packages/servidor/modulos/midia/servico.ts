import {
  arquivoMidiaIdSchema,
  eventoDominioIdSchema,
  type ArquivoMidiaId,
  type ConfirmarUploadEntrada,
  type ContextoAutenticado,
  type DecisaoCatalogoMidia,
  type EmpresaId,
  type EventoDominio,
  type PedirUrlLeituraEntrada,
  type PedirUrlLeituraSaida,
  type PedirUrlUploadEntrada,
  type PedirUrlUploadSaida,
  type RegistroArquivoMidia,
  type TipoMidia,
  type UsuarioId,
  type VerificarGravacao,
} from "@mind/contrato";
import { and, eq, or, sql } from "drizzle-orm";
import type { presign } from "@distilled.cloud/aws4signer";
import { Cause, Data, Effect, Redacted } from "effect";

import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import { arquivosMidia } from "./schema";
import type { decodificarCredenciaisR2 } from "./r2";

export class MidiaNaoEncontrada extends Data.TaggedError(
  "MidiaNaoEncontrada",
) {}
export class MidiaJaConfirmada extends Data.TaggedError("MidiaJaConfirmada") {}
export class MetadadosMidiaInvalidos extends Data.TaggedError(
  "MetadadosMidiaInvalidos",
) {}
export class FalhaR2 extends Data.TaggedError("FalhaR2")<{
  readonly operacao: "inspecionar" | "lerLegenda" | "entregar";
  readonly detalhe:
    | {
        readonly origem: "armazenamento" | "corpo";
        readonly causa: Redacted.Redacted<unknown>;
      }
    | {
        readonly origem: "prazo";
        readonly causa: Redacted.Redacted<Cause.TimeoutError>;
      }
    | {
        readonly origem: "resposta" | "metadados";
        readonly causa: Redacted.Redacted<Error>;
      }
    | {
        readonly origem: "configuracao";
        readonly causa: Redacted.Redacted<
          Effect.Error<ReturnType<typeof decodificarCredenciaisR2>>
        >;
      }
    | {
        readonly origem: "assinatura";
        readonly causa: Redacted.Redacted<
          Effect.Error<ReturnType<typeof presign>>
        >;
      };
}> {}
export class FalhaLinkMidia extends Data.TaggedError("FalhaLinkMidia")<{
  readonly causa: unknown;
}> {}

export class LegendaInvalida extends Data.TaggedError("LegendaInvalida") {}
export class LegendaAlterada extends Data.TaggedError("LegendaAlterada") {}

export const lerLegendaR2 = (
  bucket: Pick<R2Bucket, "get">,
  arquivo: Pick<MidiaLeitura, "chaveR2" | "etag">,
) =>
  Effect.gen(function* () {
    const objeto = yield* Effect.tryPromise({
      try: () =>
        bucket.get(arquivo.chaveR2, {
          onlyIf: { etagMatches: arquivo.etag },
        }),
      catch: (causa) =>
        new FalhaR2({
          operacao: "lerLegenda",
          detalhe: { origem: "armazenamento", causa: Redacted.make(causa) },
        }),
    });
    if (objeto === null) return yield* new MidiaNaoEncontrada();
    if (!("body" in objeto)) return yield* new LegendaAlterada();
    if (
      objeto.httpMetadata?.contentType?.split(";")[0]?.trim().toLowerCase() !==
      "text/vtt"
    )
      return yield* new LegendaInvalida();
    return yield* Effect.tryPromise({
      try: () => objeto.text(),
      catch: (causa) =>
        new FalhaR2({
          operacao: "lerLegenda",
          detalhe: { origem: "corpo", causa: Redacted.make(causa) },
        }),
    });
  }).pipe(Effect.timeout("10 seconds"));

export interface MidiaLeitura {
  readonly chaveR2: string;
  readonly tipo: TipoMidia;
  readonly etag: string;
  readonly tamanhoBytes: number;
}

export interface ArmazenamentoMidia {
  readonly lerLegenda: (
    arquivo: Parameters<typeof lerLegendaR2>[1],
  ) => ReturnType<typeof lerLegendaR2>;
  readonly inspecionar: (chaveR2: string) => Effect.Effect<
    {
      readonly tamanho: number;
      readonly etag: string;
      readonly contentType: string | undefined;
    } | null,
    FalhaR2
  >;
  readonly assinarUpload: (
    chaveR2: string,
    cabecalhos: PedirUrlUploadSaida["cabecalhosUpload"],
    validadeSegundos: number,
  ) => Effect.Effect<
    { readonly urlUpload: string; readonly expiraEm: string },
    FalhaLinkMidia
  >;
  readonly assinarLeitura: (
    arquivo: MidiaLeitura,
    validadeSegundos: number,
  ) => Effect.Effect<PedirUrlLeituraSaida, FalhaLinkMidia>;
}

export const chaveDoArquivo = (
  empresa: EmpresaId | null,
  id: ArquivoMidiaId,
  nome: string,
) =>
  `midia/${empresa === null ? "catalogo" : `e-${encodeURIComponent(empresa)}`}/a-${encodeURIComponent(id)}/n-${encodeURIComponent(nome)}`;

const validadeUploadSegundos = 900;

export const prepararEscopoCatalogoMidia = (
  transacao: TransacaoComContexto,
  contexto: ContextoAutenticado,
) =>
  transacao.consultas.execute(
    sql`select set_config('app.midia_plataforma', ${contexto.papeis.includes("plataforma") ? "sim" : "nao"}, true)`,
  );

export const pedirUpload = (
  armazenamento: ArmazenamentoMidia,
  contexto: ContextoAutenticado,
  entrada: PedirUrlUploadEntrada,
) =>
  Effect.gen(function* () {
    const arquivoId = arquivoMidiaIdSchema.parse(crypto.randomUUID());
    const cabecalhosUpload: PedirUrlUploadSaida["cabecalhosUpload"] = {
      "content-type": entrada.contentType,
      "if-none-match": "*",
    };
    const link = yield* armazenamento.assinarUpload(
      chaveDoArquivo(
        entrada.escopo === "catalogo" ? null : contexto.empresaId,
        arquivoId,
        entrada.nomeArquivo,
      ),
      cabecalhosUpload,
      validadeUploadSegundos,
    );
    return {
      arquivoId,
      cabecalhosUpload,
      ...link,
    } satisfies PedirUrlUploadSaida;
  });

export const confirmarEnvio = (
  banco: BancoComContexto,
  armazenamento: ArmazenamentoMidia,
  contexto: ContextoAutenticado,
  entrada: ConfirmarUploadEntrada,
) =>
  Effect.gen(function* () {
    const chaveR2 = chaveDoArquivo(
      entrada.escopo === "catalogo" ? null : contexto.empresaId,
      entrada.arquivoId,
      entrada.nomeArquivo,
    );
    const objeto = yield* armazenamento.inspecionar(chaveR2);
    if (objeto === null) {
      return yield* new MidiaNaoEncontrada();
    }
    if (
      objeto.tamanho !== entrada.tamanhoBytes ||
      (entrada.tipo === "video" &&
        objeto.contentType?.split(";")[0]?.trim().toLowerCase() !== "video/mp4")
    ) {
      return yield* new MetadadosMidiaInvalidos();
    }
    const registro: RegistroArquivoMidia = {
      id: entrada.arquivoId,
      ...(entrada.escopo === "catalogo"
        ? { escopo: "catalogo", empresaId: null }
        : { escopo: "privada", empresaId: contexto.empresaId }),
      tipo: entrada.tipo,
      tamanhoBytes: objeto.tamanho,
      duracaoSegundos: entrada.duracaoSegundos,
      criadoEm: new Date().toISOString(),
    };
    return yield* banco.executar(contexto, (tx) =>
      Effect.gen(function* () {
        if (registro.escopo === "catalogo") {
          yield* prepararEscopoCatalogoMidia(tx, contexto);
        }
        const [inserido] = yield* tx.consultas
          .insert(arquivosMidia)
          .values({ ...registro, chaveR2, etag: objeto.etag })
          .onConflictDoNothing()
          .returning({ id: arquivosMidia.id });
        if (inserido === undefined) {
          return yield* new MidiaJaConfirmada();
        }
        const evento: EventoDominio = {
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          tipo: "midia.enviada",
          empresa: contexto.empresaId,
          versao: 1,
          ocorridoEm: registro.criadoEm,
          payload: {
            arquivoId: registro.id,
            tipo: registro.tipo,
            tamanhoBytes: registro.tamanhoBytes,
            duracaoSegundos: registro.duracaoSegundos,
          },
        };
        yield* tx.registrarEvento(evento);
        return registro;
      }),
    );
  });

export class AutorizacaoCatalogoIndisponivel extends Data.TaggedError(
  "AutorizacaoCatalogoIndisponivel",
) {}

export type AutorizarCatalogo = (
  contexto: ContextoAutenticado,
  arquivoId: ArquivoMidiaId,
) => Effect.Effect<DecisaoCatalogoMidia, Error>;

export const pedirLeitura = (
  banco: BancoComContexto,
  armazenamento: ArmazenamentoMidia,
  contexto: ContextoAutenticado,
  entrada: PedirUrlLeituraEntrada,
  autorizarCatalogo: AutorizarCatalogo,
) =>
  Effect.gen(function* () {
    const [arquivo] = yield* banco.executar(contexto, (tx) =>
      tx.consultas
        .select({
          chaveR2: arquivosMidia.chaveR2,
          etag: arquivosMidia.etag,
          tipo: arquivosMidia.tipo,
          escopo: arquivosMidia.escopo,
          tamanhoBytes: arquivosMidia.tamanhoBytes,
        })
        .from(arquivosMidia)
        .where(eq(arquivosMidia.id, entrada.arquivoId)),
    );
    if (arquivo === undefined) {
      return yield* new MidiaNaoEncontrada();
    }
    if (
      arquivo.escopo === "catalogo" &&
      !contexto.papeis.includes("plataforma")
    ) {
      const decisao = yield* autorizarCatalogo(contexto, entrada.arquivoId);
      if (decisao === "indisponivel") {
        return yield* new AutorizacaoCatalogoIndisponivel();
      }
      if (decisao === "negada") {
        return yield* new MidiaNaoEncontrada();
      }
    }
    return yield* armazenamento.assinarLeitura(
      arquivo,
      entrada.validadeSegundos,
    );
  });

/** Só uploads confirmados têm registro; a consulta não lê chave R2 nem assina URL. */
export const verificarGravacao = (
  banco: BancoComContexto,
  usuarioId: UsuarioId,
  { empresaId, arquivoId }: VerificarGravacao,
) =>
  banco.executar({ empresaId, usuarioId }, (tx) =>
    tx.consultas
      .select({ id: arquivosMidia.id })
      .from(arquivosMidia)
      .where(
        and(
          eq(arquivosMidia.id, arquivoId),
          eq(arquivosMidia.tipo, "video"),
          or(
            eq(arquivosMidia.escopo, "catalogo"),
            and(
              eq(arquivosMidia.escopo, "privada"),
              eq(arquivosMidia.empresaId, empresaId),
            ),
          ),
        ),
      )
      .pipe(
        Effect.flatMap(([registro]) =>
          registro === undefined
            ? Effect.fail(new MidiaNaoEncontrada())
            : Effect.succeed(null),
        ),
      ),
  );
