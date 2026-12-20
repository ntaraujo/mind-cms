import jsQR from "jsqr";

/**
 * Lê o texto de um QR numa foto tirada pelo aparelho: o QR da sala, que o
 * aluno fotografa, e o QR do ingresso, que a equipe fotografa na entrada.
 * Devolve null quando a foto não tem QR legível.
 */
export const lerQrDaFoto = async (arquivo: File): Promise<string | null> => {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const largura = Math.round(bitmap.width * escala);
  const altura = Math.round(bitmap.height * escala);
  const tela = new OffscreenCanvas(largura, altura);
  const contexto = tela.getContext("2d");
  if (contexto === null) throw new Error("O aparelho não desenha a foto");
  contexto.drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();
  const pixels = contexto.getImageData(0, 0, largura, altura);
  const achado = jsQR(pixels.data, largura, altura);
  return achado === null ? null : achado.data;
};
