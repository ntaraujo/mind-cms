import { timingSafeEqual } from "node:crypto";
import { Data, Effect } from "effect";

const ITERACOES = 100_000;

export class FalhaDerivacaoSenha extends Data.TaggedError(
  "FalhaDerivacaoSenha",
)<{ readonly causa: unknown }> {}

export class HashSenhaArmazenadoIlegivel extends Data.TaggedError(
  "HashSenhaArmazenadoIlegivel",
)<{ readonly causa: unknown }> {}

export class HashSenhaArmazenadoInvalido extends Data.TaggedError(
  "HashSenhaArmazenadoInvalido",
)<{ readonly bytesArmazenados: number; readonly bytesEsperados: number }> {}

const paraBase64 = (bytes: Uint8Array) => {
  let binario = "";
  for (const byte of bytes) {
    binario += String.fromCharCode(byte);
  }
  return btoa(binario);
};

const deBase64 = (texto: string) =>
  Effect.try({
    try: () =>
      Uint8Array.from(atob(texto), (caractere) => caractere.charCodeAt(0)),
    catch: (causa) => new HashSenhaArmazenadoIlegivel({ causa }),
  });

const derivar = (senha: string, sal: Uint8Array<ArrayBuffer>) =>
  Effect.gen(function* () {
    const material = yield* Effect.tryPromise({
      try: () =>
        crypto.subtle.importKey(
          "raw",
          new TextEncoder().encode(senha),
          "PBKDF2",
          false,
          ["deriveBits"],
        ),
      catch: (causa) => new FalhaDerivacaoSenha({ causa }),
    });
    const bits = yield* Effect.tryPromise({
      try: () =>
        crypto.subtle.deriveBits(
          { name: "PBKDF2", salt: sal, iterations: ITERACOES, hash: "SHA-256" },
          material,
          256,
        ),
      catch: (causa) => new FalhaDerivacaoSenha({ causa }),
    });
    return new Uint8Array(bits);
  });

export const gerarHashSenha = (senha: string) =>
  Effect.gen(function* () {
    const sal = crypto.getRandomValues(new Uint8Array(16));
    const derivada = yield* derivar(senha, sal);
    return { sal: paraBase64(sal), hash: paraBase64(derivada) };
  });

/** Gera o hash e mede quanto a derivação levou. */
export const gerarHashSenhaMedido = (senha: string) =>
  Effect.gen(function* () {
    const inicio = performance.now();
    const derivada = yield* gerarHashSenha(senha);
    return { ...derivada, duracaoMs: performance.now() - inicio };
  });

export const verificarHashSenha = (senha: string, sal: string, hash: string) =>
  Effect.gen(function* () {
    const salBytes = yield* deBase64(sal);
    const esperado = yield* deBase64(hash);
    const calculado = yield* derivar(senha, salBytes);
    if (esperado.byteLength !== calculado.byteLength) {
      return yield* new HashSenhaArmazenadoInvalido({
        bytesArmazenados: esperado.byteLength,
        bytesEsperados: calculado.byteLength,
      });
    }
    return timingSafeEqual(esperado, calculado);
  });
