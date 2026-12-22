import { senhaMaxima, senhaMinima } from "@mind/contrato";
import { Data, Effect } from "effect";
import { impedirCoordenacaoCarga } from "../../src/agendamentos/coordenacao";

import {
  criarOperacoesIdentidade,
  ErroIdentidade,
  transacaoIdentidade,
} from "./auth";
import {
  carregarIdentidadesDemonstracao,
  emailPlataformaDemonstracao,
} from "./carga";
import { gerarHashSenhaMedido, verificarHashSenha } from "./hash-credencial";

export class SenhaDemoInvalida extends Data.TaggedError("SenhaDemoInvalida")<{
  readonly variavel: string;
  readonly minimo: number;
  readonly maximo: number;
}> {}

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
      gerarHash: (valor) =>
        gerarHashSenhaMedido(valor).pipe(
          Effect.mapError((causa) => new ErroIdentidade({ causa })),
        ),
      verificarHash: (valor, sal, hash) =>
        verificarHashSenha(valor, sal, hash).pipe(
          Effect.mapError((causa) => new ErroIdentidade({ causa })),
        ),
    },
    cabecalhos,
    impedirCoordenacaoCarga,
    // A carga não responde a um navegador: o cache da sessão não segue.
    [],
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
export const lerSenhaDemo = (variavel: string) =>
  Effect.suspend(() => {
    const valor = process.env[variavel];
    return valor === undefined ||
      valor.length < senhaMinima ||
      valor.length > senhaMaxima
      ? Effect.fail(
          new SenhaDemoInvalida({
            variavel,
            minimo: senhaMinima,
            maximo: senhaMaxima,
          }),
        )
      : Effect.succeed(valor);
  });
