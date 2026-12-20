import {
  destinoWebhookIdSchema,
  entregaWebhookIdSchema,
  empresaIdSchema,
  eventoDominioIdSchema,
  integracoesContrato,
  type ContextoAutenticado,
  type DestinoWebhook,
  type EmpresaId,
  type EntregaWebhook,
} from "@mind/contrato";

import type { Definidores } from "./contexto";
import type { SaidaEventos } from "./saida";

interface RegistroDestino {
  readonly empresaId: EmpresaId;
  readonly destino: DestinoWebhook;
  readonly entregas: readonly EntregaWebhook[];
}

/** Demonstra somente gestão e leitura de histórico; nunca envia webhooks. */
export const criarMockIntegracoes = (
  { autenticada }: Definidores,
  saida: Pick<SaidaEventos, "registrar">,
) => {
  const registrarNegacao = (contexto: ContextoAutenticado, recurso: string) =>
    saida.registrar(contexto.empresaId, new Date(), {
      tipo: "auditoria.registro_solicitado",
      payload: {
        usuarioId: contexto.usuarioId,
        acao: "acesso_negado",
        recurso,
      },
    });
  const minuto = 60_000;
  const agora = Date.now();
  const minutosAtras = (quantos: number) =>
    new Date(agora - quantos * minuto).toISOString();

  const destinoDemo: DestinoWebhook = {
    id: destinoWebhookIdSchema.parse("08d4b8e4-a47d-4bcc-9fac-bca1bb6ec49b"),
    url: "https://integracao.example.invalid/webhooks/mind",
    eventos: ["matricula.criada", "presenca.registrada"],
    criadoEm: minutosAtras(120),
  };

  const destinos = new Map<DestinoWebhook["id"], RegistroDestino>([
    [
      destinoDemo.id,
      {
        empresaId: empresaIdSchema.parse("empresa-lumen"),
        destino: destinoDemo,
        entregas: [
          {
            id: entregaWebhookIdSchema.parse(
              "e428a947-9df1-4b96-bd85-8c35b9151afc",
            ),
            eventoId: eventoDominioIdSchema.parse("evento-demo-presenca-1"),
            tipo: "presenca.registrada",
            situacao: "falhou",
            tentativas: 3,
            ultimaTentativaEm: minutosAtras(15),
            codigoResposta: null,
          },
          {
            id: entregaWebhookIdSchema.parse(
              "61a8201c-bfc2-462c-9a4b-ba0072b3ff06",
            ),
            eventoId: eventoDominioIdSchema.parse("evento-demo-matricula-1"),
            tipo: "matricula.criada",
            situacao: "entregue",
            tentativas: 1,
            ultimaTentativaEm: minutosAtras(45),
            codigoResposta: 204,
          },
        ],
      },
    ],
  ]);

  const proprio = (empresaId: EmpresaId, id: DestinoWebhook["id"]) => {
    const registro = destinos.get(id);
    return registro?.empresaId === empresaId ? registro : undefined;
  };

  const rotas = integracoesContrato;
  return {
    destinos: {
      listar: autenticada(rotas.destinos.listar).handler(
        ({ context, errors }) => {
          if (!context.papeis.includes("admin")) {
            registrarNegacao(context, "integracoes.destinos.listar");
            throw errors.SEM_PERMISSAO();
          }
          return [...destinos.values()]
            .filter(({ empresaId }) => empresaId === context.empresaId)
            .map(({ destino }) => destino)
            .sort(
              (a, b) =>
                b.criadoEm.localeCompare(a.criadoEm) ||
                a.id.localeCompare(b.id),
            );
        },
      ),
      cadastrar: autenticada(rotas.destinos.cadastrar).handler(
        ({ context, input, errors }) => {
          if (!context.papeis.includes("admin")) {
            registrarNegacao(context, "integracoes.destinos.cadastrar");
            throw errors.SEM_PERMISSAO();
          }
          const destino: DestinoWebhook = {
            id: destinoWebhookIdSchema.parse(crypto.randomUUID()),
            url: input.url,
            eventos: [
              ...new Set<DestinoWebhook["eventos"][number]>(input.eventos),
            ],
            criadoEm: new Date().toISOString(),
          };
          destinos.set(destino.id, {
            empresaId: context.empresaId,
            destino,
            entregas: [],
          });
          return destino;
        },
      ),
      alterarEventos: autenticada(rotas.destinos.alterarEventos).handler(
        ({ context, input, errors }) => {
          if (!context.papeis.includes("admin")) {
            registrarNegacao(context, "integracoes.destinos.alterarEventos");
            throw errors.SEM_PERMISSAO();
          }
          const registro = proprio(context.empresaId, input.destinoId);
          if (registro === undefined) {
            registrarNegacao(context, "integracoes.destinos.alterarEventos");
            throw errors.NAO_ENCONTRADO();
          }
          const destino = {
            ...registro.destino,
            eventos: [
              ...new Set<DestinoWebhook["eventos"][number]>(input.eventos),
            ],
          };
          destinos.set(destino.id, { ...registro, destino });
          return destino;
        },
      ),
      remover: autenticada(rotas.destinos.remover).handler(
        ({ context, input, errors }) => {
          if (!context.papeis.includes("admin")) {
            registrarNegacao(context, "integracoes.destinos.remover");
            throw errors.SEM_PERMISSAO();
          }
          const registro = proprio(context.empresaId, input.destinoId);
          if (registro === undefined) {
            registrarNegacao(context, "integracoes.destinos.remover");
            throw errors.NAO_ENCONTRADO();
          }
          destinos.delete(input.destinoId);
          return registro.destino;
        },
      ),
    },
    entregas: autenticada(rotas.entregas).handler(
      ({ context, input, errors }) => {
        if (!context.papeis.includes("admin")) {
          registrarNegacao(context, "integracoes.entregas");
          throw errors.SEM_PERMISSAO();
        }
        const registro = proprio(context.empresaId, input.destinoId);
        if (registro === undefined) {
          registrarNegacao(context, "integracoes.entregas");
          throw errors.NAO_ENCONTRADO();
        }
        return registro.entregas;
      },
    ),
  };
};
