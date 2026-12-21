import { Effect, Result } from "effect";

const origemUploadMock = "mind-midia-mock://navegador";
const caminhoUpload = "/upload/";

export const urlUploadMock = (
  id: string,
  origem: string,
  transporte: "navegador" | "http",
) =>
  transporte === "navegador"
    ? new URL(
        caminhoUpload + encodeURIComponent(id),
        origemUploadMock,
      ).toString()
    : new URL(
        `/midia/mock/upload/${encodeURIComponent(id)}`,
        origem,
      ).toString();

export const pertenceAoUploadMock = (
  pedido: Request,
  origem: string,
  transporte: "navegador" | "http",
) => {
  const url = new URL(pedido.url);
  if (transporte === "http") {
    return (
      url.origin === new URL(origem).origin &&
      url.pathname.startsWith("/midia/mock/upload/")
    );
  }
  return (
    url.protocol === "mind-midia-mock:" &&
    url.host === "navegador" &&
    url.pathname.startsWith(caminhoUpload)
  );
};

export type FalhaLeituraUpload = {
  readonly tipo: "falhou";
  readonly causa: Error | DOMException;
};

type CorpoUpload =
  | { tipo: "recebido"; bytes: Blob }
  | { tipo: "sem-corpo" }
  | { tipo: "vencido" }
  | FalhaLeituraUpload;

// Só a instância que recebeu a Response pode acessar a causa. Sem histórico,
// log ou serialização; a entrada desaparece quando a Response é coletada.
const diagnosticos = new WeakMap<Response, FalhaLeituraUpload>();

export const diagnosticoLeituraUpload = (resposta: Response) =>
  diagnosticos.get(resposta);

export const responderFalhaLeitura = (
  falha: FalhaLeituraUpload,
  status: 400 | 401 | 408,
) => {
  const resposta =
    status === 400
      ? Response.json({ codigo: "LEITURA_UPLOAD_FALHOU" }, { status })
      : new Response(null, { status });
  diagnosticos.set(resposta, falha);
  return resposta;
};

const falhaLeitura =
  (mensagem: string) =>
  (causa: unknown): FalhaLeituraUpload => ({
    tipo: "falhou",
    causa:
      causa instanceof Error || causa instanceof DOMException
        ? causa
        : new Error(mensagem, { cause: causa }),
  });

export const lerCorpoUpload = (
  pedido: Request,
  restanteMs: number,
): Effect.Effect<CorpoUpload> =>
  Effect.gen(function* () {
    if (pedido.body === null) return { tipo: "sem-corpo" };
    if (pedido.bodyUsed || pedido.body.locked) {
      return {
        tipo: "falhou",
        causa: new Error("O corpo da requisição já foi aberto"),
      };
    }
    const corpo = pedido.body;
    const abertura = yield* Effect.result(
      Effect.try({
        try: () => corpo.getReader(),
        catch: falhaLeitura("Falha ao abrir o corpo do upload"),
      }),
    );
    if (Result.isFailure(abertura)) return abertura.failure;
    const leitor = abertura.success;
    const partes: BlobPart[] = [];
    // O prazo é o fim da validade da URL ou o fim da própria requisição.
    const prazo = AbortSignal.any([
      pedido.signal,
      AbortSignal.timeout(restanteMs),
    ]);
    let erroCancelamento: Error | null = null;
    const cancelar = () => {
      Effect.runFork(
        Effect.tryPromise({
          try: () => leitor.cancel(prazo.reason),
          catch: (causa) =>
            new Error("Falha ao cancelar leitura do upload", { cause: causa }),
        }).pipe(
          Effect.catch((falha) =>
            Effect.sync(() => {
              erroCancelamento = falha;
            }),
          ),
        ),
      );
    };

    const ler = Effect.gen(function* () {
      if (prazo.aborted) return { tipo: "vencido" } satisfies CorpoUpload;
      for (;;) {
        const { done, value } = yield* Effect.tryPromise({
          try: () => leitor.read(),
          catch: falhaLeitura("Falha ao ler upload"),
        });
        if (erroCancelamento !== null)
          return {
            tipo: "falhou",
            causa: erroCancelamento,
          } satisfies CorpoUpload;
        if (prazo.aborted) return { tipo: "vencido" } satisfies CorpoUpload;
        if (done)
          return {
            tipo: "recebido",
            bytes: new Blob(partes),
          } satisfies CorpoUpload;
        partes.push(value.slice());
      }
    });

    prazo.addEventListener("abort", cancelar, { once: true });
    return yield* ler.pipe(
      Effect.result,
      Effect.map((resultado): CorpoUpload => Result.merge(resultado)),
      Effect.ensuring(
        Effect.sync(() => {
          prazo.removeEventListener("abort", cancelar);
          leitor.releaseLock();
        }),
      ),
    );
  });
