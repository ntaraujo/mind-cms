import {
  criarIndiceTutorMock,
  type LeitorIndexacaoTutorMock,
} from "./indice-tutor";
import type { SaidaEventos } from "./saida";

export const conectarIndiceTutorMock = (
  saida: SaidaEventos,
  leitor: LeitorIndexacaoTutorMock,
) => {
  const indice = criarIndiceTutorMock(leitor);
  const cancelar = saida.ouvirAssincrono((evento, signal) => {
    if (
      evento.tipo === "aula.publicada" ||
      evento.tipo === "documento_apoio.publicado"
    ) {
      return indice.consumir(evento, signal);
    }
    return Promise.resolve();
  });
  return { indice, cancelar };
};
