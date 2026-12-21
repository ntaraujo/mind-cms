import { DurableObject } from "cloudflare:workers";

import {
  gerarHashSenha,
  verificarHashSenha,
} from "../modulos/identidade/hash-credencial";

export class HashSenha extends DurableObject {
  async gerarHash(senha: string) {
    const inicio = performance.now();
    const derivada = await gerarHashSenha(senha);
    return { ...derivada, duracaoMs: performance.now() - inicio };
  }

  async verificarHash(senha: string, sal: string, hash: string) {
    return verificarHashSenha(senha, sal, hash);
  }
}
