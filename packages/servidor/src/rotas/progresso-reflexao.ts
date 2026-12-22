import type { ClienteContrato, ContextoAutenticado } from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { DependenciasComposicaoProgresso } from "../../modulos/progresso/composicao";
import { FalhaProgresso } from "../../modulos/progresso/portas";

export const criarPortasReflexaoProgresso = (
  conteudo: Pick<ClienteContrato["conteudo"], "curso">,
  privacidade: Pick<ClienteContrato["privacidade"], "mascararTexto">,
) =>
  ({
    aulaReflexao: (_contexto, aulaId) =>
      Effect.gen(function* () {
        const { curso } = yield* Effect.tryPromise({
          try: (signal) => conteudo.curso({ aulaId }, { signal }),
          catch: (causa) =>
            new FalhaProgresso({
              tipo:
                causa instanceof ORPCError && causa.code === "SEM_PERMISSAO"
                  ? "sem_permissao"
                  : causa instanceof ORPCError &&
                      causa.code === "NAO_ENCONTRADO"
                    ? "nao_encontrado"
                    : "interno",
              causa: new Error("Falha na leitura do curso publicado", {
                cause: causa,
              }),
            }),
        });
        const aula = curso.modulos
          .flatMap(({ aulas }) => aulas)
          .find(({ id }) => id === aulaId);
        if (aula === undefined) {
          return yield* new FalhaProgresso({
            tipo: "nao_encontrado",
            causa: new Error("Aula publicada não encontrada"),
          });
        }
        if (aula.perguntaReflexao === null) {
          return yield* new FalhaProgresso({
            tipo: "nao_encontrado",
            causa: new Error("Aula publicada sem pergunta de reflexão"),
          });
        }
        return { cursoId: curso.id, pergunta: aula.perguntaReflexao };
      }),
    mascarar: (_contexto, texto) =>
      Effect.tryPromise({
        try: (signal) => privacidade.mascararTexto({ texto }, { signal }),
        catch: (causa) =>
          new FalhaProgresso({
            tipo:
              causa instanceof ORPCError && causa.code === "SEM_PERMISSAO"
                ? "sem_permissao"
                : "interno",
            causa: new Error("Falha no mascaramento da reflexão", {
              cause: causa,
            }),
          }),
      }).pipe(Effect.map((resultado) => resultado.texto)),
  }) satisfies Pick<
    DependenciasComposicaoProgresso,
    "aulaReflexao" | "mascarar"
  >;

export const criarLeituraConsentimentosProgresso =
  (privacidade: Pick<ClienteContrato["privacidade"], "minhaPrivacidade">) =>
  (_contexto: ContextoAutenticado) =>
    Effect.tryPromise({
      try: (signal) => privacidade.minhaPrivacidade(undefined, { signal }),
      catch: (causa) =>
        new FalhaProgresso({
          tipo:
            causa instanceof ORPCError && causa.code === "SEM_PERMISSAO"
              ? "sem_permissao"
              : "interno",
          causa: new Error("Falha na leitura dos consentimentos do titular", {
            cause: causa,
          }),
        }),
    }).pipe(Effect.map((resultado) => resultado.consentimentos));
