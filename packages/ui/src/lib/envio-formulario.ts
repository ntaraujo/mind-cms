import { ORPCError } from "@orpc/client";

import { chamar, type CodigoErroBase } from "@/contrato/erros";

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
 * Para ações da tela (salvar, criar, publicar): além dos erros de negócio
 * que `chamar` separa, qualquer outra falha também volta como resultado,
 * para o botão sair do "enviando" e a tela mostrar a causa: na entrada recusada,
 * cada campo e o motivo que o contrato deu. O erro original segue em
 * `causa`. Nada é tentado de novo nem escondido.
 */
export const enviarFormulario = async <T>(
  promessa: Promise<T>,
): Promise<
  | { ok: true; valor: T }
  | {
      ok: false;
      codigo: CodigoErroBase | "FALHA";
      mensagem: string;
      /** O erro original, quando a falha não é de negócio. */
      causa?: unknown;
    }
> => {
  try {
    return await chamar(promessa);
  } catch (erro) {
    if (erro instanceof ORPCError && erro.code === "BAD_REQUEST") {
      const detalhes = problemasDaEntrada(erro.data);
      return {
        ok: false,
        codigo: "FALHA",
        mensagem:
          detalhes.length === 0
            ? erro.message
            : `o contrato recusou ${detalhes.join("; ")}`,
        causa: erro,
      };
    }
    return {
      ok: false,
      codigo: "FALHA",
      mensagem: erro instanceof Error ? erro.message : String(erro),
      causa: erro,
    };
  }
};
