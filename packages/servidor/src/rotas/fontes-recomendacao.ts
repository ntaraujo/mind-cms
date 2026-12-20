import type { ClienteContrato, ContextoAutenticado } from "@mind/contrato";
import { Effect } from "effect";

import type { FontesRecomendacao } from "../../modulos/recomendacao/rotas";

export const criarFontesRecomendacao = (
  clienteDaSessao: (
    contexto: ContextoAutenticado,
  ) => Pick<
    ClienteContrato,
    "configuracao" | "conteudo" | "eventosAoVivo" | "progresso"
  >,
) =>
  ({
    configuracao: (contexto) => clienteDaSessao(contexto).configuracao,
    ler: (contexto) =>
      Effect.tryPromise({
        try: async () => {
          const cliente = clienteDaSessao(contexto);
          const [catalogo, progresso, agenda] = await Promise.all([
            cliente.conteudo.catalogo(),
            cliente.progresso.meu(),
            cliente.eventosAoVivo.agenda({}),
          ]);
          return { jornadas: catalogo.jornadas, progresso, agenda };
        },
        catch: (cause) =>
          new Error("Falha ao carregar fontes do aluno para Recomendação", {
            cause,
          }),
      }),
    aula: (contexto, aulaId) =>
      Effect.tryPromise({
        try: () => clienteDaSessao(contexto).conteudo.aula({ aulaId }),
        catch: (cause) =>
          new Error("Falha ao carregar aula para Recomendação", { cause }),
      }),
  }) satisfies FontesRecomendacao;
