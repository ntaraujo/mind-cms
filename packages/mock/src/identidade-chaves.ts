import {
  chaveApiIdSchema,
  contrato,
  type ChaveApi,
  type ChaveApiId,
  type ContextoAutenticado,
  type ContextoChaveApi,
} from "@mind/contrato";

import type { Definidores } from "./contexto";
import type { SaidaEventos } from "./saida";

export const criarChavesApiMock = (
  lerCredencial: () => string | null,
  saida: Pick<SaidaEventos, "registrar">,
) => {
  const chaves = new Map<
    ChaveApiId,
    { readonly empresaId: ContextoAutenticado["empresaId"]; dados: ChaveApi }
  >();
  // Apenas o mock efêmero precisa reconhecer o valor que acabou de emitir.
  // A credencial não faz parte do registro de metadados nem sai na listagem.
  const credenciaisPorChave = new Map<string, ChaveApiId>();

  const resolverChaveApi = (): ContextoChaveApi | null => {
    const credencial = lerCredencial();
    if (credencial === null) return null;
    const id = credenciaisPorChave.get(credencial);
    if (id === undefined) return null;
    const chave = chaves.get(id);
    if (chave === undefined) return null;
    chave.dados = { ...chave.dados, ultimoUsoEm: new Date().toISOString() };
    return { empresaId: chave.empresaId, escopos: chave.dados.escopos };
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

  const criarRotas = ({ autenticada, comChaveApi }: Definidores) => {
    const rotas = contrato.identidade;
    return {
      criarChaveApi: autenticada(rotas.criarChaveApi).handler(
        ({ context, input, errors }) => {
          if (!autorizado(context, "identidade.criarChaveApi"))
            throw errors.SEM_PERMISSAO();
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
        },
      ),
      listarChavesApi: autenticada(rotas.listarChavesApi).handler(
        ({ context, errors }) => {
          if (!autorizado(context, "identidade.listarChavesApi"))
            throw errors.SEM_PERMISSAO();
          return [...chaves.values()]
            .filter((chave) => chave.empresaId === context.empresaId)
            .map((chave) => chave.dados);
        },
      ),
      revogarChaveApi: autenticada(rotas.revogarChaveApi).handler(
        ({ context, input, errors }) => {
          if (!autorizado(context, "identidade.revogarChaveApi"))
            throw errors.SEM_PERMISSAO();
          const chave = chaves.get(input.id);
          if (chave?.empresaId !== context.empresaId)
            throw errors.NAO_ENCONTRADO();
          chaves.delete(input.id);
          for (const [credencial, id] of credenciaisPorChave) {
            if (id === input.id) {
              credenciaisPorChave.delete(credencial);
              break;
            }
          }
          return null;
        },
      ),
      chaveApiAtual: comChaveApi(rotas.chaveApiAtual).handler(
        ({ context }) => context,
      ),
    };
  };

  return { criarRotas, resolverChaveApi };
};
