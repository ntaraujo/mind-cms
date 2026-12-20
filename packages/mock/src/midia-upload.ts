/**
 * Transporta somente os PUTs de upload reservados na instância do mock.
 * O endereço é uma referência para este adaptador, não para DNS/R2.
 */
const origemUploadMock = "mind-midia-mock://navegador";
const caminhoUpload = "/upload/";

export const urlUploadMock = (id: string) =>
  new URL(caminhoUpload + encodeURIComponent(id), origemUploadMock).toString();

export const pertenceAoUploadMock = (pedido: Request) => {
  const url = new URL(pedido.url);
  return (
    url.protocol === "mind-midia-mock:" &&
    url.host === "navegador" &&
    url.pathname.startsWith(caminhoUpload)
  );
};

type CorpoUpload =
  | { tipo: "recebido"; bytes: Blob }
  | { tipo: "sem-corpo" }
  | { tipo: "vencido" }
  | { tipo: "falhou"; causa: Error };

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
  const leitor = pedido.body.getReader();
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
      causa: new Error("Falha ao ler upload", { cause: causa }),
    };
  } finally {
    prazo.removeEventListener("abort", cancelar);
    leitor.releaseLock();
  }
};
