import {
  consumirEventos,
  registrarRecebimento,
  type ConsumidorTransacional,
} from "./consumidor";
import type { criarServicoProgresso } from "../../modulos/progresso/servico";

export const consumirEventosComProgresso = <E, R>(
  corpos: readonly unknown[],
  progresso: ReturnType<typeof criarServicoProgresso>,
  consumir: ConsumidorTransacional<E, R>,
) =>
  consumirEventos(corpos, (evento) =>
    evento.tipo === "presenca.registrada"
      ? progresso.consumirPresenca(evento, (tx) => consumir(tx, evento))
      : registrarRecebimento(evento, consumir),
  );
