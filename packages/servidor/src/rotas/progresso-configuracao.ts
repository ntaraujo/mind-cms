import type { ClienteContrato, ContextoAutenticado } from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { DependenciasComposicaoProgresso } from "../../modulos/progresso/composicao";
import { FalhaProgresso } from "../../modulos/progresso/portas";

export const criarConfiguracaoProgresso = (
  cliente: (
    contexto: ContextoAutenticado,
  ) => Pick<ClienteContrato["configuracao"], "minhaConfiguracao">,
) => {
  const ler = (contexto: ContextoAutenticado) =>
    Effect.tryPromise({
      try: () => cliente(contexto).minhaConfiguracao({}),
      catch: (causa) =>
        new FalhaProgresso({
          tipo:
            causa instanceof ORPCError && causa.code === "SEM_PERMISSAO"
              ? "sem_permissao"
              : "interno",
          causa: new Error("Falha ao ler configuração do aluno", {
            cause: causa,
          }),
        }),
    });

  return {
    limiteVideo: (contexto: ContextoAutenticado) =>
      ler(contexto).pipe(
        Effect.map((configuracao) => configuracao.limiteConclusaoVideo),
      ),
    configuracaoMeuProgresso: (contexto: ContextoAutenticado) =>
      ler(contexto).pipe(
        Effect.map((configuracao) => ({
          limiteVideo: configuracao.limiteConclusaoVideo,
          metaPadrao: configuracao.metaSemanalPadrao,
        })),
      ),
  } satisfies Pick<
    DependenciasComposicaoProgresso,
    "limiteVideo" | "configuracaoMeuProgresso"
  >;
};
