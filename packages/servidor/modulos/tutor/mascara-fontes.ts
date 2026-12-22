import { aplicarMascaramento, type FonteTutor } from "@mind/contrato";

export const mascararTextoFonteTutor = (texto: string) =>
  aplicarMascaramento(texto).saida.texto;

export const mascararFonteTutor = (fonte: FonteTutor): FonteTutor => {
  const titulo = mascararTextoFonteTutor(fonte.titulo);
  const trecho = mascararTextoFonteTutor(fonte.trecho);
  if (fonte.tipo === "documento") {
    return {
      tipo: fonte.tipo,
      documentoId: fonte.documentoId,
      titulo,
      trecho,
      secao: mascararTextoFonteTutor(fonte.secao),
    };
  }
  return {
    tipo: fonte.tipo,
    aulaId: fonte.aulaId,
    href: fonte.href,
    titulo,
    trecho,
  };
};
