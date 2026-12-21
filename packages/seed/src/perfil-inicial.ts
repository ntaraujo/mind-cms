import {
  usuarioIdSchema,
  type ParticipantesDemonstracao,
} from "@mind/contrato";
import { montarPerfisIniciaisDemonstracao, perfilMarina } from "@mind/mock";
import { empresasDemonstracao } from "./empresas";

export const montarPerfisDaCarga = (
  participantes: ParticipantesDemonstracao,
  respondidoEm: Date,
) =>
  [
    ...montarPerfisIniciaisDemonstracao(participantes),
    ...empresasDemonstracao.map(({ id }) => ({
      empresaId: id,
      usuarioId: usuarioIdSchema.parse("usuario-marina"),
      perfil: perfilMarina,
    })),
  ].map((dados) => ({
    ...dados,
    respondidoEm: respondidoEm.toISOString(),
  }));
