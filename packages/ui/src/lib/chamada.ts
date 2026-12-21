import { ORPCError, safe } from "@orpc/client";

import type { CodigoErroBase } from "@/contrato/erros";
import { comPrazo, PrazoVencido } from "@/lib/prazo";

/**
 * O resultado de uma chamada ao contrato, como valor: a tela decide o que
 * mostrar sem `throw` nem `try/catch`. Os códigos de negócio vêm do contrato;
 * `SEM_RESPOSTA` é o prazo técnico do navegador e `FALHA` é qualquer outro
 * erro, com a mensagem original.
 */
export type Falha = {
  readonly ok: false;
  readonly codigo: CodigoErroBase | "SEM_RESPOSTA" | "FALHA";
  readonly mensagem: string;
};
export type Resultado<T> = { readonly ok: true; readonly valor: T } | Falha;

const codigosBase: readonly CodigoErroBase[] = [
  "NAO_AUTENTICADO",
  "SEM_PERMISSAO",
  "NAO_ENCONTRADO",
  "ENTRADA_INVALIDA",
  "ENTREGA_INDISPONIVEL",
  "CONFLITO",
];
const ehCodigoBase = (codigo: unknown): codigo is CodigoErroBase =>
  codigosBase.some((base) => base === codigo);

/**
 * A validação do oRPC manda em `data.issues` cada problema, com o caminho do
 * campo e a mensagem do schema. Vira "campo: mensagem".
 */
const problemasDaEntrada = (dados: unknown): readonly string[] => {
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
        ? problema.path.map((parte: unknown) => String(parte)).join(".")
        : "";
    return [
      caminho === "" ? problema.message : `${caminho}: ${problema.message}`,
    ];
  });
};

/** Prazo técnico do navegador para cada chamada; não é prazo do contrato. */
const prazoChamadaMs = 2 * 60_000;
const semResposta =
  "O navegador não recebeu resposta em 2 minutos e parou de esperar.";

/**
 * Chama o contrato e devolve o resultado como valor. Nada é repetido nem
 * escondido: a falha volta com a causa original para a tela mostrar.
 */
export const executar = async <T>(
  chamada: (sinal: AbortSignal) => Promise<T>,
): Promise<Resultado<T>> => {
  const [erro, valor] = await safe(
    comPrazo(prazoChamadaMs, semResposta, chamada),
  );
  if (erro === null) return { ok: true, valor };
  if (erro instanceof PrazoVencido)
    return { ok: false, codigo: "SEM_RESPOSTA", mensagem: erro.message };
  if (erro instanceof ORPCError) {
    const codigo: unknown = erro.code;
    if (erro.defined && ehCodigoBase(codigo))
      return { ok: false, codigo, mensagem: erro.message };
    if (codigo === "BAD_REQUEST") {
      const detalhes = problemasDaEntrada(erro.data);
      return {
        ok: false,
        codigo: "FALHA",
        mensagem:
          detalhes.length === 0
            ? erro.message
            : `o contrato recusou ${detalhes.join("; ")}`,
      };
    }
  }
  return {
    ok: false,
    codigo: "FALHA",
    mensagem: erro instanceof Error ? erro.message : String(erro),
  };
};

/**
 * O texto de uma falha para a tela. Sem resposta, não afirma que a ação
 * falhou: diz que o navegador parou de esperar.
 */
export const motivoDaFalha = (acao: string, falha: Falha) => {
  switch (falha.codigo) {
    case "SEM_RESPOSTA":
      return `Ao ${acao}, o navegador não recebeu resposta em 2 minutos e parou de esperar. A operação pode ter sido concluída no servidor.`;
    case "SEM_PERMISSAO":
      return `Sua conta não tem permissão para ${acao}.`;
    case "NAO_ENCONTRADO":
      return `Não conseguimos ${acao}: o item não existe mais.`;
    case "CONFLITO":
      return `Não conseguimos ${acao}: ${falha.mensagem}.`;
    case "NAO_AUTENTICADO":
      return `Sua sessão terminou. Entre de novo para ${acao}.`;
    case "ENTRADA_INVALIDA":
    case "ENTREGA_INDISPONIVEL":
    case "FALHA":
      return `Não conseguimos ${acao}: ${falha.mensagem}`;
  }
};
