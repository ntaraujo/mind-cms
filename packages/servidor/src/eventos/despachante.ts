import type { EventoDominio } from "@mind/contrato";
import type { ConsumidoresWorker } from "./consumidor";

export const selecionarConsumidores = (
  consumidores: ConsumidoresWorker,
  evento: EventoDominio,
) =>
  Object.freeze(
    Object.values(consumidores)
      .map((assinante) => assinante.selecionar(evento))
      .filter((assinante) => assinante !== null),
  );
