import { Badge } from "@/componentes/ui/badge";
import { rotuloSituacao, type SituacaoConteudo } from "@/lib/situacao-conteudo";

export function SeloSituacao({ situacao }: { situacao: SituacaoConteudo }) {
  return (
    <Badge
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
