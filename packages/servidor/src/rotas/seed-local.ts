import {
  empresaIdSchema,
  prazosTitularPadrao,
  usuarioIdSchema,
  type ContextoAutenticado,
} from "@mind/contrato";
import { createRouterClient } from "@orpc/server";
import { Effect, Redacted } from "effect";

import { AoVivoFalhaCoordenacao } from "../../modulos/eventos-ao-vivo/servico";
import { FalhaLinkMidia, FalhaR2 } from "../../modulos/midia/servico";
import { criarProtecaoWebhook } from "../../modulos/integracoes/segredo";
import {
  hostPostgresLocal,
  nomeBancoDaIssue,
  portaPostgresLocal,
} from "../banco/config-local";
import { criarServicoBanco, ServicoBanco } from "../banco/servico";
import { criarRouter } from "./index";

/** Exclusivo do CLI local, sem montar HTTP, filas, login nem serviços hospedados. */
export const criarClienteSeedLocal = () => {
  const bancoLocal = nomeBancoDaIssue("26");
  const ator: ContextoAutenticado = {
    empresaId: empresaIdSchema.parse("seed-plataforma-local"),
    usuarioId: usuarioIdSchema.parse("seed-plataforma-local"),
    papeis: ["plataforma"],
  };
  const abrirBanco = criarServicoBanco(
    `postgresql://mind_app@${hostPostgresLocal}:${portaPostgresLocal}/${bancoLocal}`,
    { publicarTopico: () => Effect.void },
  );
  const executar: Parameters<typeof criarRouter>[1] = (operacao) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.flatMap(abrirBanco, (banco) =>
          operacao.pipe(Effect.provideService(ServicoBanco, banco)),
        ),
      ),
    );
  const servicoExterno = () =>
    new Error("Serviço externo não participa do seed local");
  const indisponivel = () => Effect.fail(servicoExterno());
  const semLink = () =>
    Effect.fail(new FalhaLinkMidia({ causa: servicoExterno() }));
  return createRouterClient(
    criarRouter(
      { autenticado: () => ator, chaveApi: () => null },
      executar,
      prazosTitularPadrao,
      async () => {
        throw new Error("Remoção de titular não participa do seed local");
      },
      {
        abrirBanco,
        autorizarCatalogo: indisponivel,
        armazenamento: {
          assinarLeitura: semLink,
          assinarUpload: semLink,
          inspecionar: () =>
            Effect.fail(new FalhaR2({ causa: servicoExterno() })),
        },
      },
      {
        emitir: () =>
          Effect.fail(new AoVivoFalhaCoordenacao({ cause: servicoExterno() })),
        aceitar: () =>
          Effect.fail(new AoVivoFalhaCoordenacao({ cause: servicoExterno() })),
      },
      criarProtecaoWebhook(Redacted.make(undefined)),
    ),
  );
};
