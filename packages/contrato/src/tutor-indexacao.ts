import { z } from "zod";

import {
  eventoAulaPublicadaSchema,
  eventoDocumentoApoioPublicadoSchema,
} from "./eventos";

const eventoPublicacaoTutorSchema = z.discriminatedUnion("tipo", [
  eventoAulaPublicadaSchema,
  eventoDocumentoApoioPublicadoSchema,
]);

export const tipoTarefaIndexacaoTutor = "tutor.indexar";

export const tarefaIndexacaoTutorSchema = z.strictObject({
  tipo: z.literal(tipoTarefaIndexacaoTutor),
  evento: eventoPublicacaoTutorSchema,
});

export type TarefaIndexacaoTutor = z.infer<typeof tarefaIndexacaoTutorSchema>;
