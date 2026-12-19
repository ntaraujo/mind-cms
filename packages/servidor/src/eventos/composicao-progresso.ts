import { consumirEventos, registrarRecebimento } from "./consumidor";
import type { criarServicoProgresso } from "../../modulos/progresso/servico";

export const consumirEventosComProgresso = (
  corpos: readonly unknown[],
  progresso: ReturnType<typeof criarServicoProgresso>,
) =>
  consumirEventos(corpos, (evento) =>
    evento.tipo === "presenca.registrada"
      ? progresso.consumirPresenca(evento)
      : registrarRecebimento(evento),
  );
