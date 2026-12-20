export const limiteRemocaoTitularMs = 30_000;
export const chavePrazoTitularDias = "MIND_PRAZO_TITULAR_DIAS";

import { z } from "zod";

import { tipoPedidoTitularSchema } from "./privacidade";

export const prazosTitularSchema = z.record(
  tipoPedidoTitularSchema,
  z.int().positive(),
);

export type PrazosTitular = z.infer<typeof prazosTitularSchema>;

export const prazosTitularPadrao = {
  copia: 15,
  correcao: 15,
  exclusao: 15,
  explicacao: 15,
} satisfies PrazosTitular;

export const somarDiasPrazoTitular = (criadoEm: Date, dias: number) => {
  const prazoEm = new Date(criadoEm);
  prazoEm.setUTCDate(prazoEm.getUTCDate() + dias);
  return prazoEm;
};
