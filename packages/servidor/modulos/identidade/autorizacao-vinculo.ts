import { fatoNominalRecomendacao, titularDoFato } from "@mind/contrato";
import type { ContextoServico, EmpresaId, UsuarioId } from "@mind/contrato";

type AlvoVinculo =
  | {
      readonly situacao: "autorizado";
      readonly empresaId: EmpresaId;
      readonly usuarioId: UsuarioId;
    }
  | { readonly situacao: "nao_autorizado" };

export const alvoVinculoPorFato = ({ servico, fato }: ContextoServico) => {
  switch (servico) {
    case "progresso":
      if (fato.tipo === "presenca.registrada") {
        return {
          situacao: "autorizado",
          empresaId: fato.empresa,
          usuarioId: fato.payload.usuarioId,
        } satisfies AlvoVinculo;
      }
      break;
    case "recomendacao":
      if (fatoNominalRecomendacao(fato))
        return {
          situacao: "autorizado",
          empresaId: fato.empresa,
          usuarioId: titularDoFato(fato),
        } satisfies AlvoVinculo;
      break;
    case "notificacoes":
      if (fato.tipo === "aula.concluida") {
        return {
          situacao: "autorizado",
          empresaId: fato.empresa,
          usuarioId: fato.payload.usuarioId,
        } satisfies AlvoVinculo;
      }
      break;
    case "tutor":
      break;
  }
  return { situacao: "nao_autorizado" } satisfies AlvoVinculo;
};
