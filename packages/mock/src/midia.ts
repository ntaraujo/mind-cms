import {
  arquivoMidiaIdSchema,
  contrato,
  type ArquivoMidiaId,
  type EmpresaId,
  type ContextoAutenticado,
  type DecisaoCatalogoMidia,
  type RegistroArquivoMidia,
} from "@mind/contrato";

import { Data, Effect } from "effect";

import type { Definidores, ResolvedorContextos } from "./contexto";
import type { SaidaEventos } from "./saida";
import { lerAcervoComPrazo, type LeituraAcervoMock } from "./dados/catalogo";
import {
  lerCorpoUpload,
  pertenceAoUploadMock,
  responderFalhaLeitura,
  urlUploadMock,
} from "./midia-upload";

type EstadoUpload =
  | { tipo: "reservado" }
  | { tipo: "recebendo" }
  | { tipo: "recebido"; bytes: Blob };

interface UploadPendente {
  readonly nomeArquivo: string;
  readonly contentType: string;
  readonly empresaId: EmpresaId | null;
  readonly chaveR2: string;
  readonly sessao: string;
  readonly expiraEmMs: number;
  readonly temporizador: ReturnType<typeof setTimeout>;
  estado: EstadoUpload;
}

const catalogosFicticios: ReadonlyArray<{
  readonly sufixo: string;
  readonly registro: Omit<
    RegistroArquivoMidia,
    "id" | "empresaId" | "criadoEm" | "escopo"
  > & { readonly chaveR2: string };
}> = [
  {
    sufixo: "video-decisao-sob-pressao",
    registro: {
      chaveR2: "cursos/decisao-sob-pressao/video.mp4",
      tipo: "video",
      tamanhoBytes: 24_000_000,
      duracaoSegundos: 240,
    },
  },
  {
    sufixo: "video-foco-e-atencao-trabalho-hibrido",
    registro: {
      chaveR2: "cursos/foco-e-atencao-trabalho-hibrido/video.mp4",
      tipo: "video",
      tamanhoBytes: 25_500_000,
      duracaoSegundos: 255,
    },
  },
  {
    sufixo: "video-conversas-dificeis",
    registro: {
      chaveR2: "cursos/conversas-dificeis/video.mp4",
      tipo: "video",
      tamanhoBytes: 21_000_000,
      duracaoSegundos: 210,
    },
  },
  {
    sufixo: "imagem-seguranca-psicologica",
    registro: {
      chaveR2: "cursos/seguranca-psicologica/aula-1.png",
      tipo: "imagem",
      tamanhoBytes: 180_000,
      duracaoSegundos: null,
    },
  },
  {
    sufixo: "anexo-guia-feedback",
    registro: {
      chaveR2: "cursos/feedback-erro-aprendizagem/guia.pdf",
      tipo: "anexo",
      tamanhoBytes: 850_000,
      duracaoSegundos: null,
    },
  },
  {
    sufixo: "transcricao-decisao-sob-pressao",
    registro: {
      chaveR2: "cursos/decisao-sob-pressao/transcricao.txt",
      tipo: "transcricao",
      tamanhoBytes: 18_000,
      duracaoSegundos: null,
    },
  },
];

const montarUrlAssinada = (
  chaveR2: string,
  validadeSegundos: number,
  expiraEm: string,
) => {
  const url = new URL(`https://midia.mock.mind.local/${chaveR2}`);
  url.searchParams.set("X-Amz-Method", "GET");
  url.searchParams.set("X-Amz-Expires", String(validadeSegundos));
  url.searchParams.set("X-Amz-Date", expiraEm);
  url.searchParams.set("X-Amz-Signature", "assinatura-ficticia-mock");
  return url.toString();
};

/** A autorização chega pelo cliente do contrato do Conteúdo. */
export type AutorizarCatalogoMock = (
  contexto: ContextoAutenticado,
  arquivoId: ArquivoMidiaId,
) => Effect.Effect<DecisaoCatalogoMidia, unknown>;

/** A leitura de empresas pelo cliente do contrato falhou. */
export class FalhaLeituraEmpresaMidia extends Data.TaggedError(
  "FalhaLeituraEmpresaMidia",
)<{ readonly causa: unknown }> {}

/** A autorização de catálogo pelo cliente do Conteúdo falhou. */
export class FalhaAutorizacaoCatalogoMidia extends Data.TaggedError(
  "FalhaAutorizacaoCatalogoMidia",
)<{ readonly causa: unknown }> {}

/** O arquivo do acervo não pôde ser lido; `causa` traz o motivo. */
export class ArquivoAcervoMidiaIndisponivel extends Data.TaggedError(
  "ArquivoAcervoMidiaIndisponivel",
)<{ readonly caminho: string; readonly causa: unknown }> {}

/** A validade pedida venceu antes de a URL de leitura ser emitida. */
export class PrazoLeituraMidiaExpirado extends Data.TaggedError(
  "PrazoLeituraMidiaExpirado",
)<{ readonly arquivoId: ArquivoMidiaId }> {}

/** A legenda do Tutor não pôde ser lida; `causa` traz o motivo. */
export class FalhaLeituraLegendaTutorMidia extends Data.TaggedError(
  "FalhaLeituraLegendaTutorMidia",
)<{ readonly arquivoId: ArquivoMidiaId; readonly causa: unknown }> {}

export const criarMidiaMock = (
  { autenticada }: Definidores,
  autorizarCatalogo: AutorizarCatalogoMock,
  autenticar: ResolvedorContextos["autenticado"],
  lerSessao: () => string | null,
  saida: Pick<SaidaEventos, "registrar">,
  empresaExiste: (empresaId: EmpresaId) => Effect.Effect<boolean, unknown>,
  arquivosAcervo: ReadonlyMap<
    ArquivoMidiaId,
    { tipo: "video" | "transcricao"; caminho: string }
  >,
  referenciasLegendas: ReadonlyMap<ArquivoMidiaId, Blob | Error>,
  origem: string,
  transporte: "navegador" | "http",
  lerAcervo: LeituraAcervoMock,
) => {
  const registros = new Map<
    string,
    RegistroArquivoMidia & { chaveR2: string; conteudo: Blob }
  >();
  const uploadsPendentes = new Map<string, UploadPendente>();
  const leituras = new Map<
    string,
    { conteudo: Blob; tipo: RegistroArquivoMidia["tipo"]; expiraEmMs: number }
  >();

  const receberLeitura = (pedido: Request) => {
    const url = new URL(pedido.url);
    if (url.origin !== new URL(origem).origin || url.pathname !== "/midia/mock")
      return new Response(null, { status: 404 });
    if (pedido.method !== "GET")
      return new Response(null, { status: 405, headers: { allow: "GET" } });
    const capacidade = url.searchParams.get("capacidade");
    const leitura = capacidade === null ? undefined : leituras.get(capacidade);
    if (leitura === undefined || leitura.expiraEmMs <= Date.now())
      return new Response(null, { status: 404 });

    const { conteudo, tipo } = leitura;
    const headers = new Headers({
      "cache-control": "private, no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    });
    if (tipo === "video") {
      headers.set("content-type", "video/mp4");
      headers.set("accept-ranges", "bytes");
      const range = pedido.headers.get("range");
      if (range !== null) {
        const partes = /^bytes=(\d*)-(\d*)$/i.exec(range);
        if (
          partes === null ||
          (partes[1] === "" && partes[2] === "") ||
          conteudo.size === 0
        ) {
          headers.set("content-range", `bytes */${conteudo.size}`);
          return new Response(null, { status: 416, headers });
        }
        const primeiro = partes[1];
        const ultimo = partes[2];
        if (primeiro === undefined || ultimo === undefined)
          return new Response(null, { status: 416, headers });
        const tamanho = BigInt(conteudo.size);
        const inicio =
          primeiro === "" ? tamanho - BigInt(ultimo) : BigInt(primeiro);
        const fim =
          primeiro === "" || ultimo === "" ? tamanho - 1n : BigInt(ultimo);
        if (fim < inicio || inicio >= tamanho) {
          headers.set("content-range", `bytes */${conteudo.size}`);
          return new Response(null, { status: 416, headers });
        }
        const inicioLimitado = Number(inicio < 0n ? 0n : inicio);
        const fimLimitado = Number(fim >= tamanho ? tamanho - 1n : fim);
        const parte = conteudo.slice(inicioLimitado, fimLimitado + 1);
        headers.set(
          "content-range",
          `bytes ${inicioLimitado}-${fimLimitado}/${conteudo.size}`,
        );
        headers.set("content-length", String(parte.size));
        return new Response(parte, { status: 206, headers });
      }
    } else if (tipo === "imagem") {
      headers.set("content-type", conteudo.type);
    } else if (
      tipo === "transcricao" &&
      conteudo.type.split(";")[0]?.trim().toLowerCase() === "text/vtt"
    ) {
      headers.set("content-type", "text/vtt; charset=utf-8");
    } else {
      headers.set("content-type", "application/octet-stream");
      headers.set("content-disposition", "attachment");
    }
    headers.set("content-length", String(conteudo.size));
    return new Response(conteudo, { headers });
  };

  const registroFicticio = (id: ArquivoMidiaId) => {
    const item = catalogosFicticios.find(({ sufixo }) => sufixo === id);
    if (item === undefined) {
      return undefined;
    }
    return {
      ...item.registro,
      id,
      escopo: "catalogo",
      empresaId: null,
      criadoEm: "2026-12-19T12:00:00.000Z",
    } satisfies RegistroArquivoMidia & { chaveR2: string };
  };

  const buscarRegistro = (id: ArquivoMidiaId) => {
    const confirmado = registros.get(id);
    if (confirmado !== undefined) return confirmado;
    const arquivo = arquivosAcervo.get(id);
    if (arquivo !== undefined)
      return { escopo: "catalogo" as const, empresaId: null, ...arquivo };
    return registroFicticio(id);
  };

  const receberUploadEfeito = (pedido: Request) =>
    Effect.gen(function* () {
      if (!pertenceAoUploadMock(pedido, origem, transporte))
        return new Response(null, { status: 404 });
      if (pedido.method !== "PUT")
        return new Response(null, { status: 405, headers: { allow: "PUT" } });
      const contexto = autenticar();
      const sessao = lerSessao();
      if (contexto === null || sessao === null)
        return new Response(null, { status: 401 });
      if (!contexto.papeis.includes("plataforma"))
        return new Response(null, { status: 403 });
      const pendente = uploadsPendentes.get(pedido.url);
      if (
        pendente === undefined ||
        pendente.sessao !== sessao ||
        (pendente.empresaId !== null &&
          pendente.empresaId !== contexto.empresaId)
      )
        return new Response(null, { status: 404 });
      const restanteMs = pendente.expiraEmMs - Date.now();
      if (restanteMs <= 0) return new Response(null, { status: 410 });
      if (
        pedido.headers.get("if-none-match") !== "*" ||
        pendente.estado.tipo !== "reservado"
      ) {
        return new Response(null, { status: 412 });
      }
      if (pedido.headers.get("content-type") !== pendente.contentType)
        return new Response(null, { status: 415 });
      pendente.estado = { tipo: "recebendo" };
      const corpo = yield* lerCorpoUpload(pedido, restanteMs);
      if (
        corpo.tipo !== "recebido" ||
        Date.now() >= pendente.expiraEmMs ||
        lerSessao() !== sessao
      ) {
        pendente.estado = { tipo: "reservado" };
        const status =
          corpo.tipo === "vencido" || Date.now() >= pendente.expiraEmMs
            ? 408
            : lerSessao() !== sessao
              ? 401
              : 400;
        return corpo.tipo === "falhou"
          ? responderFalhaLeitura(corpo, status)
          : new Response(null, { status });
      }
      const autorizado = autenticar();
      if (autorizado === null || !autorizado.papeis.includes("plataforma")) {
        pendente.estado = { tipo: "reservado" };
        return new Response(null, { status: 403 });
      }
      pendente.estado = { tipo: "recebido", bytes: corpo.bytes };
      return new Response(null, { status: 201 });
    });

  /** Fronteira com quem hospeda o mock: responde a um `fetch` de upload. */
  const receberUpload = (pedido: Request) =>
    Effect.runPromise(receberUploadEfeito(pedido));

  const criarRotas = (
    autenticada: Definidores["autenticada"],
    autorizarCatalogo: AutorizarCatalogoMock,
  ) => ({
    verificarGravacao: autenticada(contrato.midia.verificarGravacao).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("plataforma"))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const existe = yield* empresaExiste(input.empresaId).pipe(
              Effect.mapError(
                (causa) => new FalhaLeituraEmpresaMidia({ causa }),
              ),
            );
            if (!existe) return yield* Effect.fail(errors.NAO_ENCONTRADO());
            const registro = buscarRegistro(input.arquivoId);
            if (
              registro === undefined ||
              registro.tipo !== "video" ||
              (registro.escopo === "privada" &&
                registro.empresaId !== input.empresaId)
            )
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            return null;
          }),
        ),
    ),
    pedirUrlUpload: autenticada(contrato.midia.pedirUrlUpload).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("plataforma"))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const arquivoId = arquivoMidiaIdSchema.parse(crypto.randomUUID());
            const empresaId =
              input.escopo === "catalogo" ? null : context.empresaId;
            const pasta = empresaId === null ? "catalogo" : empresaId;
            const chaveR2 = `midia/${pasta}/${arquivoId}/${input.nomeArquivo}`;
            const sessao = lerSessao();
            if (sessao === null)
              return yield* Effect.fail(errors.NAO_AUTENTICADO());
            const validadeMs = 900_000;
            const expiraEmMs = Date.now() + validadeMs;
            const expiraEm = new Date(expiraEmMs).toISOString();
            const urlUpload = urlUploadMock(arquivoId, origem, transporte);
            // A remoção única no vencimento libera a reserva e os bytes órfãos.
            const temporizador = setTimeout(
              () => uploadsPendentes.delete(urlUpload),
              validadeMs,
            );
            uploadsPendentes.set(urlUpload, {
              nomeArquivo: input.nomeArquivo,
              contentType: input.contentType,
              empresaId,
              chaveR2,
              sessao,
              expiraEmMs,
              temporizador,
              estado: { tipo: "reservado" },
            });
            return {
              arquivoId,
              cabecalhosUpload: {
                "content-type": input.contentType,
                "if-none-match": "*",
              },
              urlUpload,
              expiraEm,
            };
          }),
        ),
    ),

    confirmarUpload: autenticada(contrato.midia.confirmarUpload).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("plataforma"))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const confirmado = registros.get(input.arquivoId);
            const empresaId =
              input.escopo === "catalogo" ? null : context.empresaId;
            if (confirmado?.empresaId === empresaId)
              return yield* Effect.fail(errors.CONFLITO());
            const urlUpload = urlUploadMock(
              input.arquivoId,
              origem,
              transporte,
            );
            const pendente = uploadsPendentes.get(urlUpload);
            if (
              pendente === undefined ||
              pendente.empresaId !== empresaId ||
              pendente.nomeArquivo !== input.nomeArquivo ||
              pendente.sessao !== lerSessao() ||
              pendente.expiraEmMs <= Date.now()
            )
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            if (pendente.estado.tipo !== "recebido")
              return yield* Effect.fail(errors.CONFLITO());
            if (pendente.estado.bytes.size !== input.tamanhoBytes)
              return yield* Effect.fail(errors.ENTRADA_INVALIDA());
            if (
              input.tipo === "video" &&
              pendente.contentType.split(";")[0]?.trim().toLowerCase() !==
                "video/mp4"
            )
              return yield* Effect.fail(errors.ENTRADA_INVALIDA());
            const registro: RegistroArquivoMidia = {
              id: input.arquivoId,
              ...(input.escopo === "catalogo"
                ? { escopo: "catalogo", empresaId: null }
                : { escopo: "privada", empresaId: context.empresaId }),
              tipo: input.tipo,
              tamanhoBytes: input.tamanhoBytes,
              duracaoSegundos: input.duracaoSegundos,
              criadoEm: new Date().toISOString(),
            };
            registros.set(registro.id, {
              ...registro,
              chaveR2: pendente.chaveR2,
              conteudo: pendente.estado.bytes.slice(
                0,
                pendente.estado.bytes.size,
                pendente.contentType,
              ),
            });
            clearTimeout(pendente.temporizador);
            uploadsPendentes.delete(urlUpload);
            saida.registrar(context.empresaId, new Date(registro.criadoEm), {
              tipo: "midia.enviada",
              payload: {
                arquivoId: registro.id,
                tipo: registro.tipo,
                tamanhoBytes: registro.tamanhoBytes,
                duracaoSegundos: registro.duracaoSegundos,
              },
            });
            return registro;
          }),
        ),
    ),

    pedirUrlLeitura: autenticada(contrato.midia.pedirUrlLeitura).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (context.papeis.length === 0)
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const registro = buscarRegistro(input.arquivoId);
            if (
              registro === undefined ||
              (registro.escopo === "privada" &&
                registro.empresaId !== context.empresaId)
            )
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            if (
              registro.escopo === "catalogo" &&
              !context.papeis.includes("plataforma")
            ) {
              const decisao = yield* autorizarCatalogo(
                context,
                input.arquivoId,
              ).pipe(
                Effect.mapError(
                  (causa) => new FalhaAutorizacaoCatalogoMidia({ causa }),
                ),
              );
              if (decisao === "indisponivel")
                return yield* Effect.fail(
                  errors.AUTORIZACAO_CATALOGO_INDISPONIVEL(),
                );
              if (decisao === "negada")
                return yield* Effect.fail(errors.NAO_ENCONTRADO());
            }
            const expiraEmMs = Date.now() + input.validadeSegundos * 1000;
            const expiraEm = new Date(expiraEmMs).toISOString();
            if ("caminho" in registro || "conteudo" in registro) {
              const conteudo =
                "caminho" in registro
                  ? yield* lerDoAcervo(registro.caminho, undefined)
                  : registro.conteudo;
              const restanteMs = expiraEmMs - Date.now();
              if (restanteMs <= 0)
                return yield* Effect.fail(
                  new PrazoLeituraMidiaExpirado({
                    arquivoId: input.arquivoId,
                  }),
                );
              if (transporte === "http") {
                const capacidade = crypto.randomUUID();
                const url = new URL("/midia/mock", origem);
                url.searchParams.set("capacidade", capacidade);
                leituras.set(capacidade, {
                  conteudo,
                  tipo: registro.tipo,
                  expiraEmMs,
                });
                setTimeout(() => leituras.delete(capacidade), restanteMs);
                return { urlLeitura: url.href, expiraEm };
              }
              const urlLeitura = URL.createObjectURL(conteudo);
              setTimeout(() => URL.revokeObjectURL(urlLeitura), restanteMs);
              return { urlLeitura, expiraEm };
            }
            return {
              urlLeitura: montarUrlAssinada(
                registro.chaveR2,
                input.validadeSegundos,
                expiraEm,
              ),
              expiraEm,
            };
          }),
        ),
    ),
  });
  /** Um arquivo do acervo, lido com o prazo de `lerAcervoComPrazo`. */
  const lerDoAcervo = (caminho: string, signal: AbortSignal | undefined) =>
    lerAcervoComPrazo(lerAcervo, caminho, signal).pipe(
      Effect.mapError(
        (causa) => new ArquivoAcervoMidiaIndisponivel({ caminho, causa }),
      ),
      Effect.flatMap(({ status, conteudo }) =>
        conteudo === null
          ? Effect.fail(
              new ArquivoAcervoMidiaIndisponivel({
                caminho,
                causa: new Error(`HTTP ${status}`),
              }),
            )
          : Effect.succeed(conteudo),
      ),
    );
  const lerArquivoTutor = (
    id: ArquivoMidiaId,
    signal: AbortSignal | undefined,
  ): Effect.Effect<
    { tipo: "encontrada"; conteudo: Blob } | { tipo: "alterada" } | null,
    FalhaLeituraLegendaTutorMidia
  > =>
    Effect.gen(function* () {
      const falhar = (causa: unknown) =>
        Effect.fail(
          new FalhaLeituraLegendaTutorMidia({ arquivoId: id, causa }),
        );
      const abortado = () => signal?.aborted === true;
      if (abortado()) return yield* falhar(signal?.reason);
      const registro = registros.get(id);
      if (registro !== undefined) {
        if (registro.tipo !== "transcricao" || registro.escopo !== "catalogo")
          return null;
        return { tipo: "encontrada" as const, conteudo: registro.conteudo };
      }
      const arquivo = arquivosAcervo.get(id);
      if (arquivo === undefined || arquivo.tipo !== "transcricao") return null;
      const referencia = referenciasLegendas.get(id);
      if (referencia === undefined)
        return yield* falhar(
          new Error("Referência inicial da legenda ausente"),
        );
      if (referencia instanceof Error) return yield* falhar(referencia);
      const resposta = yield* lerAcervoComPrazo(
        lerAcervo,
        arquivo.caminho,
        signal,
      ).pipe(
        Effect.mapError(
          (causa) =>
            new FalhaLeituraLegendaTutorMidia({ arquivoId: id, causa }),
        ),
      );
      if (resposta.status === 404) return null;
      if (resposta.conteudo === null)
        return yield* falhar(new Error("Legenda do acervo indisponível"));
      const conteudo = resposta.conteudo;
      const bytes = (blob: Blob) =>
        Effect.tryPromise({
          try: () => blob.arrayBuffer(),
          catch: (causa) =>
            new FalhaLeituraLegendaTutorMidia({ arquivoId: id, causa }),
        }).pipe(Effect.map((buffer) => new Uint8Array(buffer)));
      const bytesIniciais = yield* bytes(referencia);
      const bytesAtuais = yield* bytes(conteudo);
      if (abortado()) return yield* falhar(signal?.reason);
      if (
        bytesIniciais.length !== bytesAtuais.length ||
        bytesIniciais.some((byte, indice) => byte !== bytesAtuais[indice])
      )
        return { tipo: "alterada" as const };
      return { tipo: "encontrada" as const, conteudo };
    });
  const rotas = criarRotas(autenticada, autorizarCatalogo);
  return { rotas, receberUpload, receberLeitura, criarRotas, lerArquivoTutor };
};
