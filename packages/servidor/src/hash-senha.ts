import { DurableObject } from "cloudflare:workers";
import { Effect } from "effect";

import {
  ErroIdentidade,
  type OperacoesHashSenha,
} from "../modulos/identidade/auth";
import {
  gerarHashSenhaMedido,
  verificarHashSenha,
} from "../modulos/identidade/hash-credencial";

export class HashSenha extends DurableObject {
  gerarHash(senha: string) {
    return Effect.runPromise(gerarHashSenhaMedido(senha));
  }

  verificarHash(senha: string, sal: string, hash: string) {
    return Effect.runPromise(verificarHashSenha(senha, sal, hash));
  }
}

/** As operações de hash de senha pelo Durable Object, chamadas por RPC. */
export const operacoesHashSenhaRemotas = (
  stub: DurableObjectStub<HashSenha>,
): OperacoesHashSenha => ({
  gerarHash: (senha) =>
    Effect.tryPromise({
      try: () => stub.gerarHash(senha),
      catch: (causa) => new ErroIdentidade({ causa }),
    }),
  verificarHash: (senha, sal, hash) =>
    Effect.tryPromise({
      try: () => stub.verificarHash(senha, sal, hash),
      catch: (causa) => new ErroIdentidade({ causa }),
    }),
});
