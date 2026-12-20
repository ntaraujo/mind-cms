import {
  eventoDominioIdSchema,
  integracoesContrato,
  integracoesEscoposApi,
  type CredencialGestao,
} from "@mind/contrato";
import { Clock, Effect } from "effect";
import {
  type BancoComContexto,
  type criarServicoBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { type criarDefinidores } from "../../src/rotas/contexto";
import {
  alterarEventosDestino,
  cadastrarDestino,
  historicoDestino,
  listarDestinos,
  removerDestino,
} from "./destinos";

const contextoDaCredencial = (credencial: CredencialGestao) => ({
  empresaId: credencial.contexto.empresaId,
  usuarioId:
    credencial.tipo === "sessao" ? credencial.contexto.usuarioId : null,
});

const permitida = (
  credencial: CredencialGestao,
  escopo: "ler" | "gerenciar",
) =>
  credencial.tipo === "sessao"
    ? credencial.contexto.papeis.includes("admin")
    : credencial.contexto.escopos.includes(integracoesEscoposApi[escopo]);

export const criarRotasIntegracoes = (
  { comSessaoOuChaveApi }: ReturnType<typeof criarDefinidores>,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
) => {
  const executar: BancoComContexto["executar"] = (contexto, corpo) =>
    Effect.scoped(
      Effect.flatMap(abrirBanco, (banco) => banco.executar(contexto, corpo)),
    );

  const auditar = (credencial: CredencialGestao, recurso: string) => {
    if (credencial.tipo !== "sessao") return Promise.resolve();
    const { empresaId, usuarioId } = credencial.contexto;
    return Effect.runPromise(
      executar({ empresaId, usuarioId }, (transacao) =>
        Effect.gen(function* () {
          const agora = yield* Clock.currentTimeMillis;
          yield* transacao.registrarEvento({
            id: eventoDominioIdSchema.parse(crypto.randomUUID()),
            tipo: "auditoria.registro_solicitado",
            empresa: empresaId,
            versao: 1,
            ocorridoEm: new Date(agora).toISOString(),
            payload: { usuarioId, acao: "acesso_negado", recurso },
          });
        }),
      ),
    );
  };

  const operar = <A, E>(
    credencial: CredencialGestao,
    corpo: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
  ) => Effect.runPromise(executar(contextoDaCredencial(credencial), corpo));

  const r = integracoesContrato;
  return {
    destinos: {
      listar: comSessaoOuChaveApi(r.destinos.listar).handler(
        async ({ context: { credencial }, errors }) => {
          if (!permitida(credencial, "ler")) {
            await auditar(credencial, "integracoes.destinos.listar");
            throw errors.SEM_PERMISSAO();
          }
          return operar(credencial, listarDestinos);
        },
      ),
      cadastrar: comSessaoOuChaveApi(r.destinos.cadastrar).handler(
        async ({ context: { credencial }, input, errors }) => {
          if (!permitida(credencial, "gerenciar")) {
            await auditar(credencial, "integracoes.destinos.cadastrar");
            throw errors.SEM_PERMISSAO();
          }
          return operar(credencial, (tx) =>
            cadastrarDestino(tx, credencial.contexto.empresaId, input),
          );
        },
      ),
      alterarEventos: comSessaoOuChaveApi(r.destinos.alterarEventos).handler(
        async ({ context: { credencial }, input, errors }) => {
          const recurso = "integracoes.destinos.alterarEventos";
          if (!permitida(credencial, "gerenciar")) {
            await auditar(credencial, recurso);
            throw errors.SEM_PERMISSAO();
          }
          const [destino] = await operar(credencial, (tx) =>
            alterarEventosDestino(tx, input.destinoId, input.eventos),
          );
          if (destino === undefined) {
            await auditar(credencial, recurso);
            throw errors.NAO_ENCONTRADO();
          }
          return destino;
        },
      ),
      remover: comSessaoOuChaveApi(r.destinos.remover).handler(
        async ({ context: { credencial }, input, errors }) => {
          const recurso = "integracoes.destinos.remover";
          if (!permitida(credencial, "gerenciar")) {
            await auditar(credencial, recurso);
            throw errors.SEM_PERMISSAO();
          }
          const [destino] = await operar(credencial, (tx) =>
            removerDestino(tx, input.destinoId),
          );
          if (destino === undefined) {
            await auditar(credencial, recurso);
            throw errors.NAO_ENCONTRADO();
          }
          return destino;
        },
      ),
    },
    entregas: comSessaoOuChaveApi(r.entregas).handler(
      async ({ context: { credencial }, input, errors }) => {
        const recurso = "integracoes.entregas";
        if (!permitida(credencial, "ler")) {
          await auditar(credencial, recurso);
          throw errors.SEM_PERMISSAO();
        }
        const entregas = await operar(credencial, (tx) =>
          historicoDestino(tx, input.destinoId),
        );
        if (entregas === null) {
          await auditar(credencial, recurso);
          throw errors.NAO_ENCONTRADO();
        }
        return entregas;
      },
    ),
  };
};
