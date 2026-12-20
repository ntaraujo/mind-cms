import {
  consumirEventos,
  registrarRecebimento,
  type ConsumidorTransacional,
  type AposCommit,
} from "./consumidor";
import type { criarServicoProgresso } from "../../modulos/progresso/servico";

export const consumirEventosComProgresso = <E, R, EP, RP>(
  corpos: readonly unknown[],
  progresso: ReturnType<typeof criarServicoProgresso>,
  consumir: ConsumidorTransacional<E, R>,
  aposCommit: AposCommit<EP, RP>,
) =>
  consumirEventos(
    corpos,
    (evento) =>
      evento.tipo === "presenca.registrada"
        ? progresso.consumirPresenca(evento, (tx) => consumir(tx, evento))
        : registrarRecebimento(evento, consumir),
    aposCommit,
  );
