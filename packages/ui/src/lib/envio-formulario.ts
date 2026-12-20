import { ORPCError, safe } from "@orpc/client";

import { ehCodigoBase, type CodigoErroBase } from "@/contrato/erros";
import { comPrazo, PrazoVencido } from "@/lib/prazo";

/**
 * A validação de entrada do oRPC manda em `data.issues` cada problema, com o
 * caminho do campo e a mensagem do schema. Vira "campo: mensagem".
 */
const problemasDaEntrada = (dados: unknown): string[] => {
  if (typeof dados !== "object" || dados === null || !("issues" in dados))
    return [];
  const { issues } = dados;
  if (!Array.isArray(issues)) return [];
  return issues.flatMap((problema: unknown) => {
    if (
      typeof problema !== "object" ||
      problema === null ||
      !("message" in problema) ||
      typeof problema.message !== "string"
    )
      return [];
    const caminho =
      "path" in problema && Array.isArray(problema.path)
        ? problema.path
            .map((parte: unknown) =>
              typeof parte === "object" && parte !== null && "key" in parte
                ? String(parte.key)
                : String(parte),
            )
            .join(".")
        : "";
    return [
      caminho === "" ? problema.message : `${caminho}: ${problema.message}`,
    ];
  });
};

/**
 * Prazo técnico de espera do navegador por cada chamada ao contrato (decisão
 * 7890163407 no PR #57). Não é prazo do contrato: ao vencer, o navegador
 * para de esperar e cancela a requisição, sem repetir, e a operação pode ter
 * sido concluída no servidor.
 */
const prazoChamadaMs = 2 * 60_000;
/** Só o que o aparelho sabe: a resposta não chegou. Serve a leitura e escrita. */
const semResposta =
  "O navegador não recebeu resposta em 2 minutos e parou de esperar.";

/**
 * Para ações da tela (salvar, criar, publicar) e para os loaders do painel:
 * toda falha volta como resultado, para o botão sair do "enviando" e a tela
 * mostrar o motivo. Na entrada recusada, o motivo lista cada campo e o que o
 * contrato disse dele. O erro original segue em `erro`, sem troca: o loader
 * o relança para a tela de erro da rota, que é quem decide ali. Nada é
 * tentado de novo nem escondido.
 */
export const enviarFormulario = async <T>(
  chamada: (sinal: AbortSignal) => Promise<T>,
): Promise<
  | { ok: true; valor: T }
  | {
      ok: false;
      codigo: CodigoErroBase | "FALHA" | "SEM_RESPOSTA";
      mensagem: string;
      erro: unknown;
    }
> => {
  const [erro, valor] = await safe(
    comPrazo(prazoChamadaMs, semResposta, chamada),
  );
  if (erro === null) return { ok: true, valor };
  if (erro instanceof PrazoVencido) {
    return { ok: false, codigo: "SEM_RESPOSTA", mensagem: erro.message, erro };
  }
  if (erro instanceof ORPCError) {
    const codigo: unknown = erro.code;
    if (erro.defined && ehCodigoBase(codigo)) {
      return { ok: false, codigo, mensagem: erro.message, erro };
    }
    if (codigo === "BAD_REQUEST") {
      const detalhes = problemasDaEntrada(erro.data);
      return {
        ok: false,
        codigo: "FALHA",
        mensagem:
          detalhes.length === 0
            ? erro.message
            : `o contrato recusou ${detalhes.join("; ")}`,
        erro,
      };
    }
  }
  return {
    ok: false,
    codigo: "FALHA",
    mensagem: erro instanceof Error ? erro.message : String(erro),
    erro,
  };
};

/**
 * O texto de uma falha de `enviarFormulario` para a tela. Sem resposta, não
 * afirma que a ação falhou: diz que o navegador parou de esperar.
 */
export const motivoDaFalha = (
  acao: string,
  falha: { readonly codigo: string; readonly mensagem: string },
) =>
  falha.codigo === "SEM_RESPOSTA"
    ? `Ao ${acao}, o navegador não recebeu resposta em 2 minutos e parou de esperar. A operação pode ter sido concluída no servidor.`
    : `Não conseguimos ${acao}: ${falha.mensagem}`;

/**
 * Leitura do painel (loader, lista auxiliar) com o mesmo prazo técnico: ao
 * vencer, o navegador para de esperar e a falha sobe para quem lê, que na
 * rota é a tela de erro.
 */
export const lerComPrazo = <T>(chamada: (sinal: AbortSignal) => Promise<T>) =>
  comPrazo(prazoChamadaMs, semResposta, chamada);
