import type { ClienteContrato, SessaoAtual } from "@mind/contrato";

import { executar, type Resultado } from "@/lib/chamada";

/**
 * A guarda da área da plataforma: o servidor diz quem é a sessão. Roda em
 * toda navegação e em todo preload, por isso só confere a sessão; o perfil
 * do menu é lido pelo layout ao entrar na área.
 */
export const conferirSessaoPlataforma = async (cliente: ClienteContrato) => {
  const sessao = await executar((signal) =>
    cliente.identidade.sessaoAtual(undefined, { signal }),
  );
  if (!sessao.ok) return { acesso: sessao };
  if (!sessao.valor.papeis.includes("plataforma"))
    return {
      acesso: {
        ok: true as const,
        valor: { tipo: "outra" as const, papeis: sessao.valor.papeis },
      },
    };
  return {
    acesso: {
      ok: true as const,
      valor: { tipo: "plataforma" as const, sessao: sessao.valor },
    },
  };
};

export type AcessoPlataforma = Awaited<
  ReturnType<typeof conferirSessaoPlataforma>
>["acesso"];

/**
 * A sessão que a guarda já conferiu, para as telas da área não pedirem de
 * novo. Uma conta de fora da plataforma não chega a ver a tela: o layout a
 * leva para a própria área.
 */
export const sessaoDaPlataforma = (
  acesso: AcessoPlataforma,
): Resultado<SessaoAtual> => {
  if (!acesso.ok) return acesso;
  if (acesso.valor.tipo === "outra")
    return {
      ok: false,
      codigo: "SEM_PERMISSAO",
      mensagem: "Esta área é da equipe da plataforma.",
    };
  return { ok: true, valor: acesso.valor.sessao };
};
