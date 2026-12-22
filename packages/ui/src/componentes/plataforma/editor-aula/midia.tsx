import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { CircleCheck, LoaderCircle, Upload } from "lucide-react";

import type { ArquivoMidiaId, ClienteContrato } from "@mind/contrato";

import { executar, type Resultado } from "@/lib/chamada";
import { cn } from "@/lib/utils";

/** Validade do endereço de leitura pedido só para mostrar a prévia. */
const validadePreviaSegundos = 3600;

/**
 * Lê o endereço assinado de um arquivo do catálogo para mostrar a prévia no
 * editor. A falha aparece no lugar da prévia, com o motivo.
 */
export function useEnderecoDoArquivo(
  cliente: ClienteContrato,
  arquivoId: ArquivoMidiaId | null,
) {
  const [leitura, setLeitura] = useState<{
    readonly arquivoId: ArquivoMidiaId;
    readonly resultado: Resultado<string>;
  } | null>(null);
  useEffect(() => {
    if (arquivoId === null) return;
    let ativa = true;
    void executar((signal) =>
      cliente.midia.pedirUrlLeitura(
        { arquivoId, validadeSegundos: validadePreviaSegundos },
        { signal },
      ),
    ).then((resultado) => {
      if (!ativa) return;
      setLeitura({
        arquivoId,
        resultado: resultado.ok
          ? { ok: true, valor: resultado.valor.urlLeitura }
          : resultado,
      });
    });
    return () => {
      ativa = false;
    };
  }, [cliente, arquivoId]);
  if (arquivoId === null || leitura === null || leitura.arquivoId !== arquivoId)
    return null;
  return leitura.resultado;
}

export type EstadoEnvio =
  | { readonly fase: "parado" }
  | { readonly fase: "enviando"; readonly nome: string }
  | { readonly fase: "falhou"; readonly motivo: string };

/**
 * Área para soltar ou escolher um arquivo. Um arquivo por vez; o tipo aceito
 * é dica para o seletor do sistema, não uma trava.
 */
export function AreaDeEnvio({
  rotulo,
  detalhe,
  aceita,
  estado,
  compacta = false,
  escura = false,
  aoEscolher,
}: {
  rotulo: string;
  detalhe: string;
  aceita: string;
  estado: EstadoEnvio;
  compacta?: boolean;
  escura?: boolean;
  aoEscolher: (arquivo: File) => void;
}) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const [sobre, setSobre] = useState(false);
  const enviando = estado.fase === "enviando";

  function soltar(evento: DragEvent<HTMLDivElement>) {
    evento.preventDefault();
    setSobre(false);
    if (enviando) return;
    const arquivo = evento.dataTransfer.files.item(0);
    if (arquivo !== null) aoEscolher(arquivo);
  }

  return (
    <div
      onDragOver={(evento) => {
        evento.preventDefault();
        if (!enviando) setSobre(true);
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={soltar}
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-quadro border-2 border-dashed text-center transition-colors",
        compacta ? "px-4 py-4" : "px-6 py-10",
        escura
          ? "border-cinza-300 text-light"
          : "border-cinza-100 bg-background",
        sobre && (escura ? "border-coral" : "border-dark bg-amarelo"),
      )}
    >
      <input
        ref={campo}
        id={id}
        type="file"
        accept={aceita}
        className="sr-only"
        disabled={enviando}
        onChange={(evento) => {
          const arquivo = evento.target.files?.item(0);
          if (arquivo !== null && arquivo !== undefined) aoEscolher(arquivo);
          evento.target.value = "";
        }}
      />
      {enviando ? (
        <p role="status" className="flex items-center gap-2 font-bold">
          <LoaderCircle aria-hidden className="size-5 animate-spin" />
          Enviando {estado.nome}
        </p>
      ) : (
        <>
          {compacta ? null : (
            <Upload aria-hidden className="size-6 text-muted-foreground" />
          )}
          <label
            htmlFor={id}
            className="cursor-pointer rounded-pilula font-bold underline-offset-4 hover:underline focus-within:outline-2 max-md:grid max-md:min-h-11 max-md:place-items-center"
          >
            {rotulo}
          </label>
          <p
            className={cn(
              "text-sm",
              escura ? "text-cinza-100" : "text-muted-foreground",
            )}
          >
            {detalhe}
          </p>
        </>
      )}
      {estado.fase === "falhou" ? (
        <p role="alert" className="text-sm font-bold text-coral-escuro">
          {estado.motivo}
        </p>
      ) : null}
    </div>
  );
}

/** Linha que confirma um arquivo já anexado, com a troca ao lado. */
export function ArquivoAnexado({
  rotulo,
  aoTrocar,
}: {
  rotulo: string;
  aoTrocar: () => void;
}) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <CircleCheck aria-hidden className="size-4 text-check" />
      <span className="font-bold">{rotulo}</span>
      <button
        type="button"
        onClick={aoTrocar}
        className="cursor-pointer rounded-pilula px-2 py-1 font-bold text-muted-foreground underline underline-offset-4 hover:text-foreground max-md:min-h-11"
      >
        Trocar
      </button>
    </p>
  );
}
