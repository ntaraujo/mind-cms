import { senhaMaxima, senhaMinima } from "@mind/contrato";
import { Effect } from "effect";

import { criarOperacoesIdentidade, transacaoIdentidade } from "./auth";
import {
  carregarIdentidadesDemonstracao,
  emailPlataformaDemonstracao,
} from "./carga";
import { gerarHashSenha, verificarHashSenha } from "./hash-credencial";

export const carregarIdentidadesLocais = (
  url: string,
  senhas: Parameters<typeof carregarIdentidadesDemonstracao>[1],
  agora: Date,
) =>
  transacaoIdentidade(url, { tipo: "credenciais" }, (tx) =>
    carregarIdentidadesDemonstracao(tx, senhas, agora),
  );

const operacoesPlataformaLocal = (
  url: string,
  origem: string,
  segredo: string,
  cabecalhos: Headers,
) =>
  criarOperacoesIdentidade(
    url,
    origem,
    segredo,
    {
      async gerarHash(valor) {
        const inicio = performance.now();
        const derivada = await gerarHashSenha(valor);
        return { ...derivada, duracaoMs: performance.now() - inicio };
      },
      verificarHash: verificarHashSenha,
    },
    cabecalhos,
  );

export const comSessaoPlataformaLocal = <A, E, R>(
  url: string,
  origem: string,
  segredo: string,
  senha: string,
  usar: (
    sessao: Effect.Success<
      ReturnType<ReturnType<typeof operacoesPlataformaLocal>["entrar"]>
    >["sessao"],
  ) => Effect.Effect<A, E, R>,
) =>
  Effect.suspend(() => {
    const cabecalhos = new Headers({ origin: origem });
    const operacoes = operacoesPlataformaLocal(
      url,
      origem,
      segredo,
      cabecalhos,
    );
    return Effect.acquireUseRelease(
      operacoes.entrar({ email: emailPlataformaDemonstracao, password: senha }),
      ({ sessao }) => usar(sessao),
      ({ cookies }) =>
        Effect.sync(() => {
          cabecalhos.set(
            "cookie",
            cookies.map((cookie) => cookie.split(";", 1).join("")).join("; "),
          );
        }).pipe(Effect.andThen(operacoes.sair()), Effect.asVoid),
    );
  });

/** A senha de uma conta de demonstração, lida da variável indicada. */
export const lerSenhaDemo = (variavel: string) => {
  const valor = process.env[variavel];
  if (
    valor === undefined ||
    valor.length < senhaMinima ||
    valor.length > senhaMaxima
  ) {
    throw new Error(
      `Defina ${variavel} com ${senhaMinima} a ${senhaMaxima} caracteres`,
    );
  }
  return valor;
};
