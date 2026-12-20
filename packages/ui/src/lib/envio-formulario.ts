import { ORPCError, safe } from "@orpc/client";

import { ehCodigoBase, type CodigoErroBase } from "@/contrato/erros";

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
 * Para ações da tela (salvar, criar, publicar) e para os loaders do painel:
 * toda falha volta como resultado, para o botão sair do "enviando" e a tela
 * mostrar o motivo. Na entrada recusada, o motivo lista cada campo e o que o
 * contrato disse dele. O erro original segue em `erro`, sem troca: o loader
 * o relança para a tela de erro da rota, que é quem decide ali. Nada é
 * tentado de novo nem escondido.
 */
export const enviarFormulario = async <T>(
  promessa: Promise<T>,
): Promise<
  | { ok: true; valor: T }
  | {
      ok: false;
      codigo: CodigoErroBase | "FALHA";
      mensagem: string;
      erro: unknown;
    }
> => {
  const [erro, valor] = await safe(promessa);
  if (erro === null) return { ok: true, valor };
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
