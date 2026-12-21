import { aplicarMascaramento, type FonteTutor } from "@mind/contrato";

export const mascararTextoFonteTutor = (texto: string) =>
  aplicarMascaramento(texto).saida.texto;

export const mascararFonteTutor = (fonte: FonteTutor): FonteTutor => {
  const titulo = mascararTextoFonteTutor(fonte.titulo);
  const trecho = mascararTextoFonteTutor(fonte.trecho);
  if (fonte.tipo === "documento") {
    return {
      ...fonte,
      titulo,
      trecho,
      secao: mascararTextoFonteTutor(fonte.secao),
    };
  }
  return { ...fonte, titulo, trecho };
};
