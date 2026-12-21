import type { EmpresaId, UsuarioId } from "@mind/contrato";
import type { NotificacoesDaEmpresa } from "../../modulos/notificacoes/canal-tempo-real";
import { planejarEntregasPush } from "../../modulos/notificacoes/push";
import { criarRepositorioNotificacoes } from "../../modulos/notificacoes/repositorio";
import {
  acordarNotificacoes,
  criarFluxoNotificacoes,
} from "../../modulos/notificacoes/tempo-real";
import type { criarServicoBanco } from "../banco/servico";

export const criarDependenciasNotificacoes = (
  banco: ReturnType<typeof criarServicoBanco>,
  canal: DurableObjectNamespace<NotificacoesDaEmpresa>,
) => ({
  repositorio: criarRepositorioNotificacoes(banco),
  planejarPush: planejarEntregasPush,
  acompanhar: criarFluxoNotificacoes(canal, banco),
  acordar: (empresaId: EmpresaId, usuarioId: UsuarioId) =>
    acordarNotificacoes(canal, empresaId, usuarioId),
});
