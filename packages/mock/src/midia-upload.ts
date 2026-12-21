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

export const lerCorpoUpload = async (
  pedido: Request,
  restanteMs: number,
): Promise<CorpoUpload> => {
  if (pedido.body === null) return { tipo: "sem-corpo" };
  if (pedido.bodyUsed || pedido.body.locked) {
    return {
      tipo: "falhou",
      causa: new Error("O corpo da requisição já foi aberto"),
    };
  }
  let leitor: ReadableStreamDefaultReader<Uint8Array>;
  try {
    leitor = pedido.body.getReader();
  } catch (causa) {
    return {
      tipo: "falhou",
      causa:
        causa instanceof Error || causa instanceof DOMException
          ? causa
          : new Error("Falha ao abrir o corpo do upload", { cause: causa }),
    };
  }
  const partes: BlobPart[] = [];
  const prazo = AbortSignal.any([
    pedido.signal,
    AbortSignal.timeout(restanteMs),
  ]);
  let erroCancelamento: Error | null = null;
  const cancelar = () => {
    void leitor.cancel(prazo.reason).catch((causa) => {
      erroCancelamento = new Error("Falha ao cancelar leitura do upload", {
        cause: causa,
      });
    });
  };

  prazo.addEventListener("abort", cancelar, { once: true });
  try {
    if (prazo.aborted) return { tipo: "vencido" };
    for (;;) {
      const { done, value } = await leitor.read();
      if (erroCancelamento !== null)
        return { tipo: "falhou", causa: erroCancelamento };
      if (prazo.aborted) return { tipo: "vencido" };
      if (done) return { tipo: "recebido", bytes: new Blob(partes) };
      partes.push(value.slice());
    }
  } catch (causa) {
    return {
      tipo: "falhou",
      causa:
        causa instanceof Error || causa instanceof DOMException
          ? causa
          : new Error("Falha ao ler upload", { cause: causa }),
    };
  } finally {
    prazo.removeEventListener("abort", cancelar);
    leitor.releaseLock();
  }
};
