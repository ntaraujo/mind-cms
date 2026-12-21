import { Badge } from "@/componentes/ui/badge";
import { rotuloSituacao, type SituacaoConteudo } from "@/lib/situacao-conteudo";
import { cn } from "@/lib/utils";

const marca: Readonly<Record<SituacaoConteudo, string>> = {
  rascunho: "bg-cinza-200",
  publicado: "bg-check",
  alterado: "bg-coral",
};

/** A situação de um item do editor, com cor e texto (a cor nunca sozinha). */
export function SeloSituacao({
  situacao,
  curto = false,
  className,
}: {
  situacao: SituacaoConteudo;
  /** Em listas, "Mudanças não publicadas" no lugar da frase longa. */
  curto?: boolean;
  className?: string;
}) {
  return (
    <Badge
      variant={
        situacao === "publicado"
          ? "sucesso"
          : situacao === "alterado"
            ? "aviso"
            : "outline"
      }
      className={cn(className)}
    >
      <span
        aria-hidden
        className={cn("size-2 rounded-redondo", marca[situacao])}
      />
      {curto && situacao === "alterado"
        ? "Mudanças não publicadas"
        : rotuloSituacao[situacao]}
    </Badge>
  );
}
