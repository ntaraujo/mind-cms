import {
  marcaAuditoria,
  chaveApiIdSchema,
  contrato,
  type ChaveApi,
  type ChaveApiId,
  type ContextoAutenticado,
  type ContextoChaveApi,
} from "@mind/contrato";
import { Effect } from "effect";

import type { Definidores } from "./contexto";
import type { SaidaEventos } from "./saida";

export const criarChavesApiMock = (saida: Pick<SaidaEventos, "registrar">) => {
  const chaves = new Map<
    ChaveApiId,
    { readonly empresaId: ContextoAutenticado["empresaId"]; dados: ChaveApi }
  >();
  // Apenas o mock efêmero precisa reconhecer o valor que acabou de emitir.
  // A credencial não faz parte do registro de metadados nem sai na listagem.
  const credenciaisPorChave = new Map<string, ChaveApiId>();

  const resolverChaveApi = (credencial: string): ContextoChaveApi | null => {
    const id = credenciaisPorChave.get(credencial);
    if (id === undefined) return null;
    const chave = chaves.get(id);
    if (chave === undefined) return null;
    chave.dados = { ...chave.dados, ultimoUsoEm: new Date().toISOString() };
    return {
      empresaId: chave.empresaId,
      chaveApiId: id,
      escopos: chave.dados.escopos,
    };
  };

  const autorizado = (contexto: ContextoAutenticado, recurso: string) => {
    if (contexto.papeis.includes("admin")) return true;
    saida.registrar(contexto.empresaId, new Date(), {
      tipo: "auditoria.registro_solicitado",
      payload: {
        usuarioId: contexto.usuarioId,
        acao: "acesso_negado",
        recurso,
      },
    });
    return false;
  };

  const criarRotas = ({ autenticada }: Definidores) => {
    const rotas = contrato.identidade.chavesApi;
    return {
      criar: autenticada(rotas.criar).handler(({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!autorizado(context, "identidade.chavesApi.criar"))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const credencial = `mock_${crypto.randomUUID()}`;
            const dados: ChaveApi = {
              ...input,
              id: chaveApiIdSchema.parse(crypto.randomUUID()),
              prefixo: credencial.slice(0, 13),
              criadaEm: new Date().toISOString(),
              ultimoUsoEm: null,
            };
            chaves.set(dados.id, { empresaId: context.empresaId, dados });
            credenciaisPorChave.set(credencial, dados.id);
            return { ...dados, chave: credencial };
          }),
        ),
      ),
      listar: autenticada(rotas.listar).handler(({ context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!autorizado(context, rotas.listar[marcaAuditoria].recurso))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            saida.registrar(context.empresaId, new Date(), {
              tipo: "auditoria.registro_solicitado",
              payload: {
                usuarioId: context.usuarioId,
                acao: "leitura_sensivel",
                recurso: rotas.listar[marcaAuditoria].recurso,
              },
            });
            return [...chaves.values()]
              .filter((chave) => chave.empresaId === context.empresaId)
              .map((chave) => chave.dados);
          }),
        ),
      ),
      revogar: autenticada(rotas.revogar).handler(
        ({ context, input, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              if (!autorizado(context, "identidade.chavesApi.revogar"))
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              const chave = chaves.get(input.id);
              if (chave?.empresaId !== context.empresaId)
                return yield* Effect.fail(errors.NAO_ENCONTRADO());
              chaves.delete(input.id);
              for (const [credencial, id] of credenciaisPorChave) {
                if (id === input.id) {
                  credenciaisPorChave.delete(credencial);
                  break;
                }
              }
              return null;
            }),
          ),
      ),
    };
  };

  return { criarRotas, resolverChaveApi };
};
