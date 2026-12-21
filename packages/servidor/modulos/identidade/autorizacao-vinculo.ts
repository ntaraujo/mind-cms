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
      switch (fato.tipo) {
        case "matricula.criada":
        case "aula.concluida":
        case "curso.concluido":
        case "trilha.concluida":
        case "sinal.recebido":
          return {
            situacao: "autorizado",
            empresaId: fato.empresa,
            usuarioId: fato.payload.usuarioId,
          } satisfies AlvoVinculo;
      }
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
