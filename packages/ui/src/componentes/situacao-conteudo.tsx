import { Badge } from "@/componentes/ui/badge";
import { cn } from "@/lib/utils";
import { rotuloSituacao, type SituacaoConteudo } from "@/lib/situacao-conteudo";

export function SeloSituacao({
  situacao,
  className,
}: {
  situacao: SituacaoConteudo;
  className?: string;
}) {
  return (
    <Badge
      className={cn(className)}
      variant={
        situacao === "publicado"
          ? "sucesso"
          : situacao === "alterado"
            ? "aviso"
            : "outline"
      }
    >
      {rotuloSituacao[situacao]}
    </Badge>
  );
}
