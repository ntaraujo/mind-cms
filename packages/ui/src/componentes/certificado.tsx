import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Copy, ExternalLink } from "lucide-react";

import { Button } from "@/componentes/ui/button";

/**
 * O link compartilhável do selo. Abre uma página pública que confirma o
 * certificado para quem não tem conta, como o LinkedIn ou um recrutador.
 */
export function LinkDoSelo({ codigoSelo }: { codigoSelo: string }) {
  const [copiado, setCopiado] = useState<"sim" | "falhou" | null>(null);
  const copiar = async () => {
    const endereco = new URL(
      `/selo/${encodeURIComponent(codigoSelo)}`,
      window.location.origin,
    ).toString();
    const [erro] = await navigator.clipboard.writeText(endereco).then(
      () => [null],
      (causa: unknown) => [causa],
    );
    setCopiado(erro === null ? "sim" : "falhou");
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => void copiar()}>
          {copiado === "sim" ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copiado === "sim" ? "Link copiado" : "Copiar link do selo"}
        </Button>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/selo/$codigoSelo" params={{ codigoSelo }} target="_blank">
            <ExternalLink aria-hidden />
            Ver selo
          </Link>
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {copiado === "falhou"
          ? "O navegador não deixou copiar. Use Ver selo e copie o endereço da página."
          : null}
      </p>
    </div>
  );
}
