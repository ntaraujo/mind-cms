import {
  empresaIdSchema,
  usuarioIdSchema,
  type ContextoAutenticado,
} from "@mind/contrato";
import { createRouterClient } from "@orpc/server";
import { Effect } from "effect";

import { AoVivoFalhaCoordenacao } from "../../modulos/eventos-ao-vivo/servico";
import { FalhaLinkMidia, FalhaR2 } from "../../modulos/midia/servico";
import {
  hostPostgresLocal,
  nomeBancoDaIssue,
  portaPostgresLocal,
} from "../banco/config-local";
import { criarServicoBanco } from "../banco/servico";
import { comporRotasCatalogo } from "./catalogo";
import { criarDefinidores } from "./contexto";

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
  const servicoExterno = () =>
    new Error("Serviço externo não participa do seed local");
  const indisponivel = () => Effect.fail(servicoExterno());
  const semLink = () =>
    Effect.fail(new FalhaLinkMidia({ causa: servicoExterno() }));
  const { conteudoGestao, empresas, eventosAoVivo } = comporRotasCatalogo(
    criarDefinidores({ autenticado: () => ator, chaveApi: () => null }),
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
  );
  return createRouterClient({ conteudoGestao, empresas, eventosAoVivo });
};
