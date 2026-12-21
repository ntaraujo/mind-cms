import {
  usuarioIdSchema,
  type ParticipantesDemonstracao,
} from "@mind/contrato";
import { montarPerfisIniciaisDemonstracao, perfilMarina } from "@mind/mock";
import { Effect } from "effect";
import { empresasDemonstracao } from "./empresas";

export const montarPerfisDaCarga = (
  participantes: ParticipantesDemonstracao,
  respondidoEm: Date,
) =>
  montarPerfisIniciaisDemonstracao(participantes).pipe(
    Effect.map((perfis) =>
      [
        ...perfis,
        ...empresasDemonstracao.map(({ id }) => ({
          empresaId: id,
          usuarioId: usuarioIdSchema.parse("usuario-marina"),
          perfil: perfilMarina,
        })),
      ].map((dados) => ({
        ...dados,
        respondidoEm: respondidoEm.toISOString(),
      })),
    ),
  );
