import { useEffect, useState } from "react";
import QRCode from "qrcode";

import { cn } from "@/lib/utils";

/** Um QR desenhado no próprio aparelho, sem serviço externo. */
export function QrDesenhado({
  codigo,
  descricao,
  className,
}: {
  codigo: string;
  descricao: string;
  className: string;
}) {
  const [desenho, setDesenho] = useState<
    | { readonly codigo: string; readonly imagem: string }
    | { readonly codigo: string; readonly falha: string }
    | null
  >(null);
  useEffect(() => {
    let ativo = true;
    QRCode.toDataURL(codigo, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 560,
      color: { dark: "#13131a", light: "#ffffff" },
    }).then(
      (imagem) => {
        if (ativo) setDesenho({ codigo, imagem });
      },
      (erro: unknown) => {
        if (ativo) {
          setDesenho({
            codigo,
            falha: erro instanceof Error ? erro.message : String(erro),
          });
        }
      },
    );
    return () => {
      ativo = false;
    };
  }, [codigo]);
  if (desenho !== null && "falha" in desenho) {
    return (
      <p role="alert" className="font-bold">
        Não conseguimos desenhar o QR: {desenho.falha}
      </p>
    );
  }
  // Enquanto o QR novo não fica pronto, nada do antigo continua na tela.
  return desenho === null || desenho.codigo !== codigo ? (
    <div className={cn(className, "bg-muted")} />
  ) : (
    <img src={desenho.imagem} alt={descricao} className={className} />
  );
}
