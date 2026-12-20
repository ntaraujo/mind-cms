import { DurableObject } from "cloudflare:workers";

const ITERACOES = 210_000;

const paraBase64 = (bytes: Uint8Array) => {
  let binario = "";
  for (const byte of bytes) {
    binario += String.fromCharCode(byte);
  }
  return btoa(binario);
};

export class HashSenha extends DurableObject {
  async gerarHash(senha: string) {
    const inicio = performance.now();
    const sal = crypto.getRandomValues(new Uint8Array(16));
    const material = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(senha),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: sal,
        iterations: ITERACOES,
        hash: "SHA-256",
      },
      material,
      256,
    );
    const duracaoMs = performance.now() - inicio;
    return {
      sal: paraBase64(sal),
      hash: paraBase64(new Uint8Array(bits)),
      duracaoMs,
    };
  }
}
