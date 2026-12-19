import { DurableObject } from "cloudflare:workers";
import { timingSafeEqual } from "node:crypto";

const ITERACOES = 210_000;

const paraBase64 = (bytes: Uint8Array) => {
  let binario = "";
  for (const byte of bytes) {
    binario += String.fromCharCode(byte);
  }
  return btoa(binario);
};

const derivar = async (senha: string, sal: Uint8Array<ArrayBuffer>) => {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(senha),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: sal, iterations: ITERACOES, hash: "SHA-256" },
      material,
      256,
    ),
  );
};

export class HashSenha extends DurableObject {
  async gerarHash(senha: string) {
    const inicio = performance.now();
    const sal = crypto.getRandomValues(new Uint8Array(16));
    const hash = await derivar(senha, sal);
    return {
      sal: paraBase64(sal),
      hash: paraBase64(hash),
      duracaoMs: performance.now() - inicio,
    };
  }

  async verificarHash(senha: string, sal: string, hash: string) {
    const salBytes = Uint8Array.from(atob(sal), (caractere) =>
      caractere.charCodeAt(0),
    );
    const esperado = Uint8Array.from(atob(hash), (caractere) =>
      caractere.charCodeAt(0),
    );
    const calculado = await derivar(senha, salBytes);
    if (esperado.byteLength !== calculado.byteLength) {
      throw new Error("Hash de senha armazenado com tamanho inválido");
    }
    return timingSafeEqual(esperado, calculado);
  }
}
