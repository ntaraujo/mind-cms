import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import { criarRotaPacoteVigentePorFato } from "../../modulos/empresas/rotas-servico";
import {
  contrato,
  type Contrato,
  FalhaEmissaoMidia,
  AutorizacaoCatalogoIndisponivel,
  FalhaResolucaoExclusaoTitular,
  type ArquivoMidiaId,
  type ClienteContrato,
  type ContextoAutenticado,
  type ContextoInicialServico,
  type ContextoInicialTransacaoTitular,
  type EmpresaId,
} from "@mind/contrato";
import {
  createRouterClient,
  implement,
  lazy,
  ORPCError,
  type Router,
} from "@orpc/server";
import {
  type criarBordaIdentidade,
  rotasIdentidade,
  rotasRedefinicaoSenha,
} from "../../modulos/identidade/rotas";
import type { criarRedefinicaoSenha } from "../../modulos/identidade/auth";
import { verificarPedidoExclusao } from "../../modulos/privacidade/pedidos";
import type { ProtecaoWebhook } from "../../modulos/integracoes/segredo";
import { criarRotasIntegracoes } from "../../modulos/integracoes/rotas";
import {
  criarRotasAoVivo,
  type DependenciasAoVivo,
} from "../../modulos/eventos-ao-vivo/rotas";
import { Effect } from "effect";
import { criarRotasConteudo } from "../../modulos/conteudo/rotas";
import { criarRotasConteudoPorFato } from "../../modulos/conteudo/fato-servico";
import { criarRotasConfiguracaoPorFato } from "../../modulos/configuracao/rotas-servico";
import { criarRotasQualidadeTutor } from "../../modulos/qualidade-tutor/rotas";
import { lerRelatorioPublicado } from "../../modulos/qualidade-tutor/relatorio-publicado";
import { criarRotasPublicacaoServico } from "../../modulos/conteudo/publicacao-servico";
import { criarRotasProgressoPorFato } from "../../modulos/progresso/fato-servico";
import { criarRotasPrivacidadePorFato } from "../../modulos/privacidade/fato-servico";
import { criarRotaCargosAdministrativos } from "../../modulos/recomendacao/cargos-servico";
import { criarRotasMidiaTutorServico } from "../../modulos/midia/tutor-servico";

import {
  criarRotasMidia,
  type DependenciasMidia,
} from "../../modulos/midia/rotas";

import { criarRotasConfiguracao } from "../../modulos/configuracao/rotas";
import { criarLeitorBemEstarLigado } from "../../modulos/configuracao/bem-estar";
import { criarLeitorAtribuicoesRecomendacao } from "../../modulos/configuracao/recomendacao";

import {
  criarRotaAuditoriaServico,
  criarRotasPrivacidade,
} from "../../modulos/privacidade/rotas";
import { criarRotaDashboard } from "../../modulos/metricas/rota";
import { criarOperacoesProgresso } from "../../modulos/progresso/composicao";
import { criarConclusaoProgresso } from "../../modulos/progresso/conclusao";
import { FalhaProgresso } from "../../modulos/progresso/portas";
import { criarRotasProgresso } from "../../modulos/progresso/rotas";
import { criarRotasRecomendacao } from "../../modulos/recomendacao/rotas";
import { criarRotasBemEstar } from "../../modulos/bem-estar/rotas";
import {
  criarRotasNotificacoes,
  FalhaConfirmacaoPresenca,
} from "../../modulos/notificacoes/rotas";
import { criarRotasTutor } from "../../modulos/tutor/rotas";
import { FalhaFronteiraTutor } from "../../modulos/tutor/fluxo";
import { projetarFontesTutor } from "./tutor-fontes";
import type { BancoComContexto } from "../banco/servico";
import type {
  PublicadorEventos,
  ReceptorDesfecho,
} from "../eventos/publicador";
import {
  criarDefinidores,
  criarNegacaoIndexacao,
  type AutorizarAcesso,
} from "./contexto";
import { criarFonteConfiguracaoRecomendacao } from "./configuracao-recomendacao";
import { criarFonteProgressoRecomendacao } from "./progresso-recomendacao";
import { criarLembreteTitular } from "./lembrete-recomendacao";
import { criarConfiguracaoProgresso } from "./progresso-configuracao";
import { criarPortasReflexaoProgresso } from "./progresso-reflexao";
import { criarFontesProgresso } from "./progresso-fontes";
import { criarRotaVinculoAuditada } from "./vinculo-auditoria";
import { verificarConsentimento } from "./composicao-bem-estar";
import { criarComposicaoAgregadosBemEstar } from "./composicao-agregados";
import { criarJornadaConclusao } from "./jornada-conclusao";
import { criarLeiturasRecomendacao } from "./recomendacao-fontes";
import { criarLeituraRetencaoTutor } from "./tutor-retencao";

/**
 * Uma parte do roteador montada só quando a requisição chega a ela, e uma
 * vez só: a maioria das requisições usa um ou dois módulos, e montar todas as
 * rotas a cada requisição custava cerca de 1 ms de CPU.
 */
const sobDemanda = <A>(montar: () => A): (() => A) => {
  const montado = Effect.runSync(Effect.cached(Effect.sync(montar)));
  return () => Effect.runSync(montado);
};

/** O carregador do roteador preguiçoso do oRPC, que só fala Promise. */
const carregar =
  <A>(parte: () => A) =>
  () =>
    Effect.runPromise(Effect.sync(() => ({ default: parte() })));

export const criarRouter = (
  borda: ReturnType<typeof criarBordaIdentidade>,
  redefinicaoSenha: ReturnType<typeof criarRedefinicaoSenha>,
  publicador: PublicadorEventos,
  receber: ReceptorDesfecho,
  autorizar: AutorizarAcesso,
  executar: Parameters<typeof criarRotasPrivacidade>[1],
  prazos: Parameters<typeof criarRotasPrivacidade>[2],
  midia: Omit<DependenciasMidia, "autorizarCatalogo"> & {
    readonly bucket: R2Bucket;
  },
  qr: DependenciasAoVivo["qr"],
  protecaoWebhook: ProtecaoWebhook,
  familias: {
    readonly progresso: Omit<
      Parameters<typeof criarOperacoesProgresso>[0],
      | "limiteVideo"
      | "configuracaoMeuProgresso"
      | "aulaReflexao"
      | "mascarar"
      | "conclusao"
      | "origemAula"
      | "verificarVinculo"
      | "curso"
      | "cursos"
      | "aulaPublicada"
    >;
    readonly recomendacao: (
      configuracao: ReturnType<typeof criarFonteConfiguracaoRecomendacao>,
      progresso: ReturnType<typeof criarFonteProgressoRecomendacao>,
      lembreteTitular: ReturnType<typeof criarLembreteTitular>,
      leituras: ReturnType<typeof criarLeiturasRecomendacao>,
    ) => Parameters<typeof criarRotasRecomendacao>[1];
    readonly notificacoes: Omit<
      Parameters<typeof criarRotasNotificacoes>[1],
      "confirmarPresenca"
    >;
    readonly tutor: Omit<
      Parameters<typeof criarRotasTutor>[2],
      "privacidade" | "retencaoMs" | "fontesAutorizadas"
    >;
  },
): Router<
  Contrato,
  ContextoInicialServico & ContextoInicialTransacaoTitular
> => {
  const definidores = criarDefinidores(borda.resolver, midia.abrirBanco);
  const { autenticada } = definidores;
  const cargos = sobDemanda(() =>
    criarRotaCargosAdministrativos(borda.resolver, midia.abrirBanco, autorizar),
  );
  const identidade = sobDemanda(() => ({
    ...rotasIdentidade(
      borda,
      definidores,
      publicador,
      receber,
      (contexto, pedidoId) =>
        executar(verificarPedidoExclusao(contexto, pedidoId)).pipe(
          Effect.mapError(
            (causa) => new FalhaResolucaoExclusaoTitular({ causa }),
          ),
        ),
      autorizar,
      createRouterClient(cargos(), { context: { capacidadeServico: null } }),
    ),
    ...rotasRedefinicaoSenha(redefinicaoSenha, borda.resolver),
    vinculoPorFato: criarRotaVinculoAuditada(
      borda.resolver,
      () => null,
      executar,
      () => null,
    ),
  }));
  const clienteIdentidade = sobDemanda(() =>
    createRouterClient(identidade(), {
      context: { capacidadeServico: null },
    }),
  );
  const configuracao = sobDemanda(() =>
    criarRotasConfiguracao(definidores, midia.abrirBanco),
  );
  const lerBemEstarLigado = criarLeitorBemEstarLigado(midia.abrirBanco);
  const fonteConfiguracao = sobDemanda(() =>
    criarFonteConfiguracaoRecomendacao(configuracao()),
  );

  const executarDashboard: BancoComContexto["executar"] = (contexto, corpo) =>
    Effect.scoped(
      midia.abrirBanco.pipe(
        Effect.flatMap((banco) => banco.executar(contexto, corpo)),
      ),
    );

  // O roteador é montado por requisição: o pacote da sessão é lido uma vez e
  // servido às leituras seguintes de Conteúdo e Eventos na mesma requisição.
  // As chamadas internas recriam o objeto do contexto, então a chave é o
  // próprio conteúdo dele.
  const pacotesDaRequisicao = new Map<string, ReturnType<typeof lerPacote>>();
  const resolverPacote: Parameters<
    typeof criarRotasConteudo
  >[1]["resolverPacote"] = (contexto) => {
    const chave = JSON.stringify([
      contexto.usuarioId,
      contexto.empresaId,
      contexto.papeis,
    ]);
    const lido = pacotesDaRequisicao.get(chave);
    if (lido !== undefined) return lido;
    const pacote = Effect.runSync(Effect.cached(lerPacote(contexto)));
    pacotesDaRequisicao.set(chave, pacote);
    return pacote;
  };
  const lerPacote = (contexto: ContextoAutenticado) => {
    // Conteúdo e Eventos usam a operação pública de Empresas com o contexto da sessão.
    const { autenticada } = criarDefinidores(
      {
        autenticado: () => Effect.succeed(contexto),
        chaveApi: () => Effect.succeed(null),
        servico: () => null,
      },
      midia.abrirBanco,
    );
    const empresas = createRouterClient(
      criarRotasEmpresas(autenticada, midia.abrirBanco, autorizar),
      { context: { capacidadeServico: null } },
    );
    return Effect.tryPromise({
      try: (signal) => empresas.configuracao(undefined, { signal }),
      catch: (cause) =>
        cause instanceof Error
          ? cause
          : new Error("Falha na leitura do pacote de Empresas", { cause }),
    }).pipe(Effect.map(({ pacote }) => pacote));
  };
  const auditoriaServico = sobDemanda(() =>
    criarRotaAuditoriaServico(borda.resolver, executar),
  );
  const empresas = sobDemanda(() => ({
    ...criarRotasEmpresas(autenticada, midia.abrirBanco, autorizar),
    pacoteVigentePorFato: criarRotaPacoteVigentePorFato(
      definidores.comServico,
      () => null,
      (contexto) =>
        createRouterClient(identidade().vinculoPorFato, { context: contexto }),
      (contexto) =>
        createRouterClient(auditoriaServico(), { context: contexto }),
    ),
  }));
  const clienteEmpresas = sobDemanda((): ClienteContrato["empresas"] =>
    createRouterClient(empresas(), { context: { capacidadeServico: null } }),
  );
  const resolverEmpresa = (empresaId: EmpresaId) =>
    Effect.tryPromise({
      try: () => clienteEmpresas().existe({ empresaId }),
      catch: (cause) =>
        new Error("Falha na consulta da empresa selecionada", { cause }),
    });
  const definidorDaSessao = (contexto: ContextoAutenticado) =>
    criarDefinidores(
      {
        autenticado: () => Effect.succeed(contexto),
        chaveApi: () => Effect.succeed(null),
        servico: borda.resolver.servico,
      },
      midia.abrirBanco,
    ).autenticada;
  const lerMidia: Parameters<typeof criarRotasConteudo>[1]["lerMidia"] =
    (contexto) => (ids) =>
      Effect.gen(function* () {
        const autorizados = yield* Effect.cached(
          consultarCatalogo(contexto, ids),
        );
        const cliente = createRouterClient(
          criarRotasMidia(
            definidorDaSessao(contexto),
            {
              ...midia,
              autorizarCatalogo: (_, id) =>
                Effect.map(autorizados, (lote) =>
                  lote.has(id) ? "aprovada" : "negada",
                ),
            },
            resolverEmpresa,
          ),
          { context: { capacidadeServico: null } },
        );
        // Fronteira com o cliente oRPC de Mídia: a falha sobe com a causa.
        return (arquivoId: ArquivoMidiaId) =>
          Effect.tryPromise({
            try: (signal) =>
              cliente.pedirUrlLeitura(
                { arquivoId, validadeSegundos: 7200 },
                { signal },
              ),
            catch: (causa) => new FalhaEmissaoMidia({ arquivoId, causa }),
          }).pipe(
            Effect.timeout("3 seconds"),
            Effect.mapError((causa) =>
              causa instanceof FalhaEmissaoMidia
                ? causa
                : new FalhaEmissaoMidia({ arquivoId, causa }),
            ),
            Effect.map(({ urlLeitura }) => urlLeitura),
          );
      });
  const consultarCatalogo = (
    contexto: ContextoAutenticado,
    arquivosIds: readonly ArquivoMidiaId[],
  ) =>
    Effect.tryPromise({
      try: (signal) =>
        createRouterClient(
          criarRotasConteudo(definidorDaSessao(contexto), {
            abrirBanco: midia.abrirBanco,
            resolverPacote,
            lerMidia,
          }),
          { context: { capacidadeServico: null } },
        ).conteudo.autorizarMidia({ arquivosIds }, { signal }),
      catch: (causa) => new AutorizacaoCatalogoIndisponivel({ causa }),
    }).pipe(
      Effect.timeout("3 seconds"),
      Effect.mapError((causa) =>
        causa instanceof AutorizacaoCatalogoIndisponivel
          ? causa
          : new AutorizacaoCatalogoIndisponivel({ causa }),
      ),
      Effect.map((autorizados) => new Set(autorizados)),
    );
  const autorizarCatalogo: DependenciasMidia["autorizarCatalogo"] = (
    contexto,
    arquivoId,
  ) =>
    consultarCatalogo(contexto, [arquivoId]).pipe(
      Effect.map((lote) => (lote.has(arquivoId) ? "aprovada" : "negada")),
    );
  const rotasMidia = sobDemanda(() =>
    criarRotasMidia(
      autenticada,
      { ...midia, autorizarCatalogo },
      resolverEmpresa,
    ),
  );
  const clienteMidia = sobDemanda(() =>
    createRouterClient(rotasMidia(), {
      context: { capacidadeServico: null },
    }),
  );
  const eventosAoVivo = sobDemanda(() =>
    criarRotasAoVivo(definidores, {
      banco: midia.abrirBanco,
      qr,
      resolverEmpresa,
      resolverPacote,
      verificarGravacao: (entrada) =>
        Effect.tryPromise({
          try: () => clienteMidia().verificarGravacao(entrada),
          catch: (cause) =>
            cause instanceof Error
              ? cause
              : new Error("Falha ao confirmar gravação em Mídia", { cause }),
        }),
    }),
  );
  const clienteEventosAoVivo = sobDemanda(() =>
    createRouterClient(eventosAoVivo(), {
      context: { capacidadeServico: null },
    }),
  );
  const privacidade = sobDemanda(() =>
    criarRotasPrivacidade(
      borda.resolver,
      executar,
      prazos,
      clienteIdentidade().removerTitular,
      (empresaId) =>
        Effect.tryPromise({
          try: (signal) => clienteEmpresas().listar(undefined, { signal }),
          catch: (cause) =>
            cause instanceof Error
              ? cause
              : new Error("Falha na consulta de empresa para auditoria", {
                  cause,
                }),
        }).pipe(
          Effect.map((lista) => lista.some(({ id }) => id === empresaId)),
        ),
    ),
  );
  const clientePrivacidade = sobDemanda(() =>
    createRouterClient(privacidade(), {
      context: { capacidadeServico: null },
    }),
  );
  const conteudo = sobDemanda(() =>
    criarRotasConteudo(autenticada, {
      abrirBanco: midia.abrirBanco,
      resolverPacote,
      lerMidia,
    }),
  );
  const clienteConteudo = sobDemanda(() =>
    createRouterClient(conteudo().conteudo, {
      context: { capacidadeServico: null },
    }),
  );
  const configuracaoProgresso = criarConfiguracaoProgresso(() =>
    createRouterClient(configuracao(), {
      context: { capacidadeServico: null },
    }),
  );
  const progresso = sobDemanda(() => {
    const reflexaoProgresso = criarPortasReflexaoProgresso(
      clienteConteudo(),
      clientePrivacidade(),
    );
    const fontesProgresso = criarFontesProgresso(
      clienteConteudo(),
      clienteIdentidade(),
    );
    const jornadaConclusao = criarJornadaConclusao(clienteConteudo());
    return criarRotasProgresso(
      definidores,
      autorizar,
      criarOperacoesProgresso({
        ...familias.progresso,
        ...configuracaoProgresso,
        ...reflexaoProgresso,
        ...fontesProgresso,
        conclusao: (_contexto) => ({
          concluir: criarConclusaoProgresso({
            nome: () =>
              Effect.tryPromise({
                try: () => clienteIdentidade().nomeParaSelo(),
                catch: (causa) =>
                  new FalhaProgresso({
                    tipo:
                      causa instanceof ORPCError &&
                      causa.code === "SEM_PERMISSAO"
                        ? "sem_permissao"
                        : "interno",
                    causa: new Error("Falha na leitura do nome para selo", {
                      cause: causa,
                    }),
                  }),
              }),
            jornada: (_titular, jornadaId) => jornadaConclusao(jornadaId),
          }),
        }),
      }),
    );
  });
  const fonteProgresso = sobDemanda(() =>
    criarFonteProgressoRecomendacao(progresso()),
  );
  const lembreteTitular = sobDemanda(() =>
    criarLembreteTitular(fonteProgresso(), conteudo().conteudo),
  );
  const recomendacao = sobDemanda(() =>
    criarRotasRecomendacao(
      borda.resolver,
      familias.recomendacao(
        fonteConfiguracao(),
        fonteProgresso(),
        lembreteTitular(),
        criarLeiturasRecomendacao(
          {
            conteudo: conteudo().conteudo,
            eventos: eventosAoVivo(),
            identidade: identidade(),
          },
          fonteConfiguracao(),
          fonteProgresso(),
          lembreteTitular(),
          criarLeitorAtribuicoesRecomendacao(midia.abrirBanco),
          clienteEmpresas(),
        ),
      ),
    ),
  );
  const negarIndexacao = criarNegacaoIndexacao((context) =>
    createRouterClient(auditoriaServico(), { context }),
  );
  const conteudoPublicacaoServico = sobDemanda(() =>
    criarRotasPublicacaoServico(definidores.comServico, null, negarIndexacao),
  );
  const publicacao = sobDemanda(() =>
    createRouterClient(conteudoPublicacaoServico(), {
      context: { capacidadeServico: null },
    }),
  );
  const os = implement(contrato).$context<
    ContextoInicialServico & ContextoInicialTransacaoTitular
  >();
  // Cada módulo do contrato é montado só quando a requisição chega a ele. O
  // `lazy` simples (e não o do implementador) também poupa o atendimento de
  // percorrer o contrato dos módulos que a requisição não usa.
  return os.router({
    conteudo: lazy(carregar(() => conteudo().conteudo)),
    conteudoGestao: lazy(carregar(() => conteudo().conteudoGestao)),
    conteudoVersoes: lazy(carregar(() => conteudo().conteudoVersoes)),
    privacidadeServico: lazy(
      carregar(() =>
        criarRotasPrivacidadePorFato(
          definidores.comServico,
          () => null,
          (context) => createRouterClient(auditoriaServico(), { context }),
        ),
      ),
    ),
    progressoServico: lazy(
      carregar(() =>
        criarRotasProgressoPorFato(
          definidores.comServico,
          () => null,
          (context) =>
            createRouterClient(identidade().vinculoPorFato, { context }),
          (context) => createRouterClient(auditoriaServico(), { context }),
        ),
      ),
    ),
    midiaTutorServico: lazy(
      carregar(() =>
        criarRotasMidiaTutorServico(
          definidores.comServico,
          null,
          Effect.tryPromise({
            try: (signal) => publicacao().aulaAtual(undefined, { signal }),
            catch: (causa) => causa,
          }),
          midia.bucket,
          negarIndexacao,
        ),
      ),
    ),
    configuracaoServico: lazy(
      carregar(() =>
        criarRotasConfiguracaoPorFato(
          definidores.comServico,
          () => null,
          (context) =>
            createRouterClient(identidade().vinculoPorFato, { context }),
          (context) => createRouterClient(auditoriaServico(), { context }),
        ),
      ),
    ),
    conteudoFatoServico: lazy(
      carregar(() =>
        criarRotasConteudoPorFato(
          definidores.comServico,
          () => null,
          (context) =>
            createRouterClient(empresas().pacoteVigentePorFato, { context }),
          (context) => createRouterClient(auditoriaServico(), { context }),
        ),
      ),
    ),
    conteudoPublicacaoServico: lazy(carregar(conteudoPublicacaoServico)),
    integracoes: lazy(
      carregar(() =>
        criarRotasIntegracoes(definidores, midia.abrirBanco, protecaoWebhook),
      ),
    ),
    configuracao: lazy(carregar(configuracao)),
    eventosAoVivo: lazy(carregar(eventosAoVivo)),
    privacidade: lazy(carregar(privacidade)),
    metricas: lazy(
      carregar(() => ({
        dashboard: criarRotaDashboard(autenticada, executarDashboard),
      })),
    ),
    progresso: lazy(carregar(progresso)),
    recomendacao: lazy(carregar(recomendacao)),
    bemEstar: lazy(
      carregar(() => ({
        ...criarRotasBemEstar(
          borda.resolver,
          midia.abrirBanco,
          lerBemEstarLigado,
          verificarConsentimento,
        ),
        agregados: criarComposicaoAgregadosBemEstar(
          borda.resolver,
          midia.abrirBanco,
        ),
      })),
    ),
    notificacoes: lazy(
      carregar(() =>
        criarRotasNotificacoes(autenticada, {
          ...familias.notificacoes,
          confirmarPresenca: (_contexto, entrada) =>
            Effect.tryPromise({
              try: (signal) =>
                clienteEventosAoVivo().inscrever(entrada, { signal }),
              catch: (causa) =>
                causa instanceof ORPCError
                  ? causa
                  : new FalhaConfirmacaoPresenca({ cause: causa }),
            }),
        }),
      ),
    ),
    qualidadeTutor: lazy(
      carregar(() =>
        criarRotasQualidadeTutor(definidores, lerRelatorioPublicado),
      ),
    ),
    tutor: lazy(
      carregar(() =>
        criarRotasTutor(definidores, autorizar, {
          ...familias.tutor,
          fontesAutorizadas: (contexto) =>
            Effect.tryPromise({
              try: (signal) => {
                const { autenticada } = criarDefinidores(
                  {
                    autenticado: () => Effect.succeed(contexto),
                    chaveApi: () => Effect.succeed(null),
                    servico: () => null,
                  },
                  midia.abrirBanco,
                );
                const cliente = createRouterClient(
                  criarRotasConteudo(autenticada, {
                    abrirBanco: midia.abrirBanco,
                    resolverPacote,
                    lerMidia,
                  }).conteudoVersoes,
                  { context: { capacidadeServico: null } },
                );
                return cliente.fontesAutorizadas(undefined, { signal });
              },
              catch: (causa) =>
                new FalhaFronteiraTutor({ fronteira: "pacote", causa }),
            }).pipe(Effect.map(projetarFontesTutor)),
          ...criarLeituraRetencaoTutor(clienteEmpresas),
          privacidade: clientePrivacidade,
        }),
      ),
    ),
    identidade: lazy(carregar(identidade)),
    empresas: lazy(carregar(empresas)),
    midia: lazy(carregar(rotasMidia)),
  });
};
