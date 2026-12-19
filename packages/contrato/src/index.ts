import { identidadeContrato } from "./identidade";
import { tutorContrato } from "./tutor";

export * from "./agendamento";
export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./rota";
export * from "./tutor";
export * from "./tutor-modelos";

export const contrato = {
  identidade: identidadeContrato,
  tutor: tutorContrato,
};

export type Contrato = typeof contrato;
