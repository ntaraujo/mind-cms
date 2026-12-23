import { ORPCError, createRouterClient, implement } from "@orpc/server";
import { Data, Effect, Result } from "effect";
import { criarAcervoMock } from "./conteudo-dados";
import { criarLeiturasMockConteudo, criarMockConteudo } from "./conteudo";
import { criarRotasPublicacaoServicoMock } from "./conteudo-publicacao-servico";
import { criarRotasMidiaTutorServicoMock } from "./midia-tutor-servico";
import { apresentarAula } from "./apresentacao-conteudo";

import {
  leiturasConsumidor,
  contrato,
  marcaAuditoria,
  verificarConsentimentoCheckinTransacional,
  verificarTitularAtivoTransacional,
  errosBase,
  eventoEncerrado,
  eventoNoPacote,
  FalhaEmissaoMidia,
  AutorizacaoCatalogoIndisponivel,
  historicoIndividualDemonstracaoSchema,
  questionarioBemEstarSchema,
  projetarFontesRecomendacao,
  decidirRecomendacao,
  resolverAtribuicoesRecomendacao,
  sessaoNoPacote,
  type ContextoAutenticado,
  type ContextoInicialServico,
  type ContextoServico,
  type FalhaConsumoEventoMock,
  type FatoDoConsumidor,
  type HistoricoIndividualDemonstracao,
  type AulaId,
  type ArquivoMidiaId,
  type ClienteContrato,
  type CursoId,
  type EventoAoVivoResumo,
  type EmpresaId,
  type InicioAdministrativo,
  type Origem,
  type UsuarioId,
  type AgendaDemonstracao,
  type ParticipantesDemonstracao,
} from "@mind/contrato";

import { paginar } from "./paginacao";
import {
  criarDefinidores,
  criarDefinidoresInternos,
  criarNegacaoIndexacao,
  type ResolvedorContextos,
} from "./contexto";
import {
  CookieIndisponivelMock,
  criarIdentidadeNavegador,
  vinculosDaPessoa,
  criarProjecaoIdentidadeMock,
  pessoaMock,
  type CookieSessao,
  type PessoaMock,
} from "./identidade-navegador";
import {
  acaoDoAplique,
  caminhoLegendas,
  carregarLegendasIniciais,
  caminhoVideo,
  type ArquivosConteudo,
  type AulaCatalogo,
  type CursoCatalogo,
} from "./dados/catalogo";
import { criarUsuariosMock, type UsuarioMock } from "./dados/contas";
import { criarGruposMembrosDashboard } from "./dados/membros-dashboard";
import { carregarParticipantesDemonstracaoMock } from "./dados/participantes-demonstracao";
import { montarPerfisIniciaisDemonstracao } from "./dados/perfis-iniciais-demonstracao";
import { criarMockEmpresas, empresasIniciais } from "./empresas";
import { criarMockPacoteVigentePorFato } from "./empresas-servico";
import { EstadoProgresso, JornadaAusenteMock } from "./estado";
import { criarChavesApiMock } from "./identidade-chaves";
import { criarMockIntegracoes } from "./integracoes";
import { criarRotaMembrosDaEmpresaMock } from "./identidade-membros";
import { criarRotaProgressoDoAluno } from "./progresso-admin";
import { calcularDashboardMock, criarDadosMetricasMock } from "./metricas";
import { criarMidiaMock } from "./midia";
import { criarMockConfiguracao } from "./configuracao";
import { criarMockBemEstar } from "./bem-estar";
import { criarMockEventosAoVivo } from "./eventos-ao-vivo";
import { historiaEventosAoVivo } from "./eventos-ao-vivo-dados";
import { criarMockNotificacoes } from "./notificacoes";
import {
  criarMockPrivacidade,
  criarProjecaoPedidosPrivacidadeMock,
} from "./privacidade";
import { criarMockPerfilInicial } from "./perfil-inicial";
import { carregarRegrasRecomendacao } from "./regras-recomendacao";
import {
  assinarSincrono,
  assinarAssincrono,
  CapacidadeTitularInvalidaMock,
  criarCoordenacaoTitularMock,
  SaidaEventos,
  type ConsumidoresMock,
} from "./saida";
import { criarRotasTutorMock } from "./tutor";
import { criarMockQualidadeTutor } from "./qualidade-tutor";
import { criarRotasConteudoPorFatoMock } from "./conteudo-fato-servico";
import { criarRotasProgressoPorFatoMock } from "./progresso-servico";
import { criarRotasConfiguracaoPorFatoMock } from "./configuracao-servico";
import { criarBuscaIndexadaTutorMock } from "./tutor-busca-indexada";
import { criarClientePublicacaoTutorMock } from "./tutor-cliente-publicacao";
import { criarComposicaoIndiceTutorMock } from "./tutor-indice-composicao";
import { criarRotasVisaoAluno } from "./visao-aluno";
import { criarConsumoRecomendacaoMock } from "./recomendacao-consumo";

/** Quem lê o dashboard: admin só da própria empresa, plataforma de qualquer uma. */
const empresaDoDashboard = (
  context: ContextoAutenticado,
  empresaFiltro: string | null,
) => {
  if (
    !context.papeis.includes("admin") &&
    !context.papeis.includes("plataforma")
  ) {
    return null;
  }
  if (context.papeis.includes("plataforma")) {
    return empresaFiltro === null ? context.empresaId : empresaFiltro;
  }
  if (empresaFiltro !== null && empresaFiltro !== context.empresaId) {
    return null;
  }
  return context.empresaId;
};

export type { CookieSessao } from "./identidade-navegador";

/** Um arquivo de demonstração falta ou não segue o contrato. */
export class DadoDemonstracaoInvalidoMock extends Data.TaggedError(
  "DadoDemonstracaoInvalidoMock",
)<{
  readonly caminho: string;
  readonly cause: unknown;
}> {}

/** A empresa não tem regras de recomendação no arquivo de demonstração. */
export class RegrasDaEmpresaAusentesMock extends Data.TaggedError(
  "RegrasDaEmpresaAusentesMock",
)<{
  readonly empresaId: EmpresaId;
}> {}

/** O cadastro publicado cita uma pessoa que a identidade não tem na empresa. */
export class CadastroSemPessoaMock extends Data.TaggedError(
  "CadastroSemPessoaMock",
)<{
  readonly usuarioId: UsuarioId;
  readonly empresaId: EmpresaId;
}> {}

/** A capacidade de serviço foi revogada antes de a leitura terminar. */
export class CapacidadeServicoRevogadaMock extends Data.TaggedError(
  "CapacidadeServicoRevogadaMock",
)<{
  readonly servico: "recomendacao" | "progresso";
}> {}

/** A operação foi abortada pelo sinal de quem a pediu. */
export class OperacaoAbortadaMock extends Data.TaggedError(
  "OperacaoAbortadaMock",
)<{
  readonly cause: unknown;
}> {}

/** A presença cita uma aula que o curso publicado não tem. */
export class AulaDaPresencaForaDoCursoMock extends Data.TaggedError(
  "AulaDaPresencaForaDoCursoMock",
)<{
  readonly aulaId: AulaId;
}> {}

/** Um módulo de runtime do mock HTTP não pôde ser carregado. */
export class FalhaCargaModuloMock extends Data.TaggedError(
  "FalhaCargaModuloMock",
)<{
  readonly modulo: string;
  readonly cause: unknown;
}> {}

/**
 * Fronteira com os clientes do contrato (oRPC, que só fala Promise): a
 * falha da chamada (o erro do contrato) passa como está, com a causa.
 */
const chamar = <T>(chamada: () => PromiseLike<T>) =>
  Effect.tryPromise({
    try: () => Promise.resolve(chamada()),
    catch: (causa) => causa,
  });

/** Falha tipada quando o sinal da tentativa já foi abortado. */
const exigirAtivo = (signal: AbortSignal) =>
  signal.aborted
    ? Effect.fail(new OperacaoAbortadaMock({ cause: signal.reason }))
    : Effect.void;

/** Lê e decodifica um JSON de demonstração; a falha leva o caminho e a causa. */
const lerJsonDemonstracao = <T>(
  arquivos: ArquivosConteudo,
  caminho: string,
  decodificar: (valor: unknown) => T,
) =>
  Effect.gen(function* () {
    const bruto = arquivos.get(caminho);
    if (bruto === undefined)
      return yield* Effect.fail(
        new DadoDemonstracaoInvalidoMock({ caminho, cause: "ausente" }),
      );
    return yield* Effect.try({
      try: () => decodificar(JSON.parse(bruto)),
      catch: (cause) => new DadoDemonstracaoInvalidoMock({ caminho, cause }),
    });
  });

const DIA_MS = 24 * 60 * 60 * 1000;
const JANELA_LEMBRETE_DIAS = 10;
const MAXIMO_RECOMENDADOS = 3;

/** Origens das decisões do Início, como a Configuração as registraria. */
const ORIGEM_PROGRESSO: Origem = {
  camada: "padrao",
  definidaPor: "progresso do aluno",
  textoVisivel: null,
};
/**
 * O mock do contrato inteiro, em memória. Recebe os arquivos do conteúdo da
 * #5 e o cookie de sessão de quem o hospeda.
 */
export interface DemonstracaoMock {
  selecionarTurmaDemonstracao: (
    participantes: ParticipantesDemonstracao,
  ) => ParticipantesDemonstracao;
  montarAgendaMetricas: (
    referencia: Date,
    turma: ParticipantesDemonstracao,
  ) => AgendaDemonstracao;
  montarAulasAoVivo: (
    agenda: AgendaDemonstracao,
  ) => Parameters<typeof criarAcervoMock>[1];
  montarMarcosPublicacaoDemonstracao: (
    referencia: Date,
    agenda: AgendaDemonstracao,
  ) => Parameters<typeof criarDadosMetricasMock>[7];
  projetarFatosProgressoDemonstracao: Parameters<
    typeof criarDadosMetricasMock
  >[5];
  projetarFatosProgressoIndividual: (
    referencia: Date,
    historico: HistoricoIndividualDemonstracao,
    cursos: readonly {
      cursoId: CursoCatalogo["base"]["id"];
      jornadaId: CursoCatalogo["base"]["jornadaId"];
      aulas: readonly {
        aulaId: AulaCatalogo["publicada"]["id"];
        tipo: AulaCatalogo["publicada"]["tipo"];
      }[];
    }[],
    marcos: Parameters<typeof criarDadosMetricasMock>[7],
  ) => Parameters<typeof criarDadosMetricasMock>[6];
}

export const criarMockComUpload = (
  arquivos: ArquivosConteudo,
  demonstracao: DemonstracaoMock,
  cookie: CookieSessao,
  resolverChaveApiDoHospedeiro: ResolvedorContextos["chaveApi"],
  lerCredencialChaveApi: () => string | null,
  origem: string,
  transporte: "navegador" | "http",
  lerAcervo: Parameters<typeof carregarLegendasIniciais>[0],
  ...contas: [] | [readonly UsuarioMock[]]
) =>
  Effect.gen(function* () {
    const participantes =
      yield* carregarParticipantesDemonstracaoMock(arquivos);
    const grupos = criarGruposMembrosDashboard(participantes);
    const partida = new Date();
    const turma = demonstracao.selecionarTurmaDemonstracao(participantes);
    const agendaMetricas = demonstracao.montarAgendaMetricas(partida, turma);
    const marcosPublicacao = demonstracao.montarMarcosPublicacaoDemonstracao(
      partida,
      agendaMetricas,
    );
    const contasIniciais =
      contas.length === 0 ? criarUsuariosMock(grupos) : contas[0];
    const regrasPorEmpresa = yield* carregarRegrasRecomendacao(arquivos);
    const regrasDaEmpresa = (empresaId: EmpresaId) => {
      const regras = regrasPorEmpresa.get(empresaId);
      return regras === undefined
        ? Effect.fail(new RegrasDaEmpresaAusentesMock({ empresaId }))
        : Effect.succeed(regras);
    };
    const questionario = yield* lerJsonDemonstracao(
      arquivos,
      "bem-estar/questionario.json",
      (valor) => questionarioBemEstarSchema.parse(valor),
    );
    const acervo = yield* criarAcervoMock(
      arquivos,
      demonstracao.montarAulasAoVivo(agendaMetricas),
    );
    const { catalogo } = acervo;
    const historicoIndividual = yield* lerJsonDemonstracao(
      arquivos,
      "demonstracao/historico-individual.json",
      (valor) => historicoIndividualDemonstracaoSchema.parse(valor),
    );
    const dadosMetricas = criarDadosMetricasMock(
      grupos,
      catalogo,
      partida,
      turma,
      agendaMetricas,
      demonstracao.projetarFatosProgressoDemonstracao,
      demonstracao.projetarFatosProgressoIndividual(
        partida,
        historicoIndividual,
        [...catalogo.cursos.values()].map((curso) => ({
          cursoId: curso.base.id,
          jornadaId: curso.base.jornadaId,
          aulas: curso.aulas.map((aula) => ({
            aulaId: aula.publicada.id,
            tipo: aula.publicada.tipo,
          })),
        })),
        marcosPublicacao,
      ),
      marcosPublicacao,
    );
    const empresas = new Map(
      empresasIniciais.map((empresa) => [empresa.id, empresa]),
    );
    const lerPacoteDaEmpresa = (empresaId: EmpresaId) =>
      empresas.get(empresaId)?.pacote;
    const saida = new SaidaEventos(
      ({ eventoId, tipo }) => {
        console.error("Falha de entrega na saída do mock", { eventoId, tipo });
      },
      () => consumidores,
    );
    const { gate, iniciarTitular, autenticarTitular, consumirTitular } =
      criarCoordenacaoTitularMock();
    const celulaExclusao = saida.criarCelulaExclusao(
      gate,
      criarProjecaoIdentidadeMock(contasIniciais),
      criarProjecaoPedidosPrivacidadeMock(partida),
    );
    const reportarExclusao = (registro: {
      etapa: "cookie" | "despacho" | "privacidade";
      desfecho: "falhou";
    }) => {
      console.error("Falha secundária de exclusão", {
        etapa: registro.etapa,
        desfecho: registro.desfecho,
      });
      return undefined;
    };
    const chavesApi = criarChavesApiMock(saida);
    const resolverChaveApi: ResolvedorContextos["chaveApi"] = () => {
      const credencial = lerCredencialChaveApi();
      return credencial === null
        ? resolverChaveApiDoHospedeiro()
        : chavesApi.resolverChaveApi(credencial);
    };
    const mockIdentidade = criarIdentidadeNavegador(
      celulaExclusao,
      cookie,
      resolverChaveApi,
      saida,
      iniciarTitular,
      reportarExclusao,
    );
    const estado = yield* EstadoProgresso.criar(
      catalogo,
      empresas,
      contasIniciais.map(pessoaMock),
      saida,
      acervo.cursosPublicadosDaJornada,
      dadosMetricas,
      historicoIndividual,
      partida,
    );
    const perfisIniciais = contasIniciais.flatMap((usuario) =>
      (contas.length === 0 ? vinculosDaPessoa(usuario) : [usuario]).map(
        ({ empresaId }) => ({
          empresaId,
          usuarioId: usuario.id,
          perfil: usuario.perfil,
        }),
      ),
    );
    if (contas.length === 0) {
      const iniciais = yield* montarPerfisIniciaisDemonstracao(participantes);
      perfisIniciais.push(...iniciais);
    }
    const perfis = criarMockPerfilInicial(catalogo, perfisIniciais);
    const atualizarCadastro = (
      evento: FatoDoConsumidor<"sincronas", "progresso">,
    ) => {
      if (evento.tipo === "usuario.criado") {
        const { usuarioId } = evento.payload;
        const empresaId = evento.empresa;
        return Effect.gen(function* () {
          const pessoa = mockIdentidade.pessoa(usuarioId);
          if (pessoa === undefined || pessoa.empresaId !== empresaId)
            return yield* Effect.fail(
              new CadastroSemPessoaMock({ usuarioId, empresaId }),
            );
          yield* estado.adicionarUsuario(pessoa);
        });
      }
      if (evento.tipo === "privacidade.exclusao_solicitada") {
        estado.excluirUsuario(evento.empresa, evento.payload.usuarioId);
        perfis.excluir(evento.empresa, evento.payload.usuarioId);
      }
      return undefined;
    };
    const resolver = mockIdentidade.resolver;
    const definidores = criarDefinidores(resolver, saida);
    const exigirAlunoRecomendacao = (
      contexto: ContextoAutenticado,
      recurso: keyof typeof contrato.recomendacao,
      errors: { SEM_PERMISSAO: () => Error },
    ) =>
      Effect.gen(function* () {
        const permitido = contexto.papeis.includes("aluno");
        const politica = contrato.recomendacao[recurso][marcaAuditoria];
        if (permitido && politica.leitura !== "dominio") return;
        saida.registrar(contexto.empresaId, new Date(), {
          tipo: "auditoria.registro_solicitado",
          payload: {
            usuarioId: contexto.usuarioId,
            acao: permitido ? "leitura_sensivel" : "acesso_negado",
            recurso: politica.recurso,
          },
        });
        if (!permitido) return yield* Effect.fail(errors.SEM_PERMISSAO());
      });
    const { publica, autenticada } = definidores;
    const autorizarProgresso = (
      contexto: ContextoAutenticado,
      recurso: keyof typeof contrato.progresso,
      titular: Pick<ContextoAutenticado, "usuarioId" | "empresaId"> | null,
      errors: { SEM_PERMISSAO: () => Error },
    ) =>
      Effect.gen(function* () {
        const permitido =
          contexto.papeis.includes("aluno") &&
          (titular === null ||
            (titular.usuarioId === contexto.usuarioId &&
              titular.empresaId === contexto.empresaId));
        const politica = contrato.progresso[recurso][marcaAuditoria];
        // No servidor, a leitura sensível entra na transação da própria
        // leitura; o mock não tem transação e registra junto com a autorização.
        if (permitido && politica.leitura !== "dominio") return;
        saida.registrar(contexto.empresaId, new Date(), {
          tipo: "auditoria.registro_solicitado",
          payload: {
            usuarioId: contexto.usuarioId,
            acao: permitido ? "leitura_sensivel" : "acesso_negado",
            recurso: politica.recurso,
          },
        });
        if (!permitido) return yield* Effect.fail(errors.SEM_PERMISSAO());
      });
    const mockEmpresas = criarMockEmpresas(autenticada, empresas, saida);
    const clienteEmpresas = createRouterClient(mockEmpresas, {
      context: { capacidadeServico: null },
    });
    const pacoteDe = (cliente: {
      configuracao: typeof clienteEmpresas.configuracao;
    }) =>
      chamar(() => cliente.configuracao()).pipe(
        Effect.map(({ pacote }) => pacote),
      );
    const lerPacoteConteudo = pacoteDe(clienteEmpresas);
    const mockConteudo = criarMockConteudo(
      autenticada,
      acervo,
      lerPacoteConteudo,
      (empresa, em, fato) => saida.registrar(empresa, em, fato),
      (contexto) => lerPacoteDaEmpresa(contexto.empresaId),
    );
    const prepararContextoTutor = (contexto: ContextoAutenticado) => {
      const tokenDaRequisicao = cookie.ler();
      const sessaoAtual = () => {
        const atual = resolver.autenticado();
        if (
          atual === null ||
          cookie.ler() !== tokenDaRequisicao ||
          atual.usuarioId !== contexto.usuarioId ||
          atual.empresaId !== contexto.empresaId ||
          !atual.papeis.includes("aluno")
        ) {
          return null;
        }
        return atual;
      };
      const sessaoValida = Effect.suspend(() =>
        sessaoAtual() === null
          ? Effect.fail(new ORPCError("UNAUTHORIZED"))
          : Effect.void,
      );
      const definidoresDaSessao = criarDefinidores(
        {
          ...resolver,
          autenticado: sessaoAtual,
        },
        saida,
      );
      const clienteEmpresasDaSessao = createRouterClient(
        criarMockEmpresas(definidoresDaSessao.autenticada, empresas, saida),
        { context: { capacidadeServico: null } },
      );
      const buscar = criarBuscaIndexadaTutorMock(indiceTutor, () => {
        const { conteudoVersoes } = criarMockConteudo(
          definidoresDaSessao.autenticada,
          acervo,
          pacoteDe(clienteEmpresasDaSessao),
          (empresa, em, fato) => saida.registrar(empresa, em, fato),
          (sessao) => lerPacoteDaEmpresa(sessao.empresaId),
        );
        return createRouterClient(conteudoVersoes, {
          context: { capacidadeServico: null },
        });
      });
      const buscarNaSessao = (escopo: Parameters<typeof buscar>[1]) =>
        Effect.gen(function* () {
          const fontes = yield* buscar(contexto, escopo);
          yield* sessaoValida;
          return fontes;
        });
      return {
        verificarSessao: sessaoValida,
        buscar: buscarNaSessao("todas"),
        buscarAulas: buscarNaSessao("aulas"),
        retencaoMs: Effect.gen(function* () {
          const { retencao } = yield* Effect.tryPromise({
            try: (signal) =>
              clienteEmpresasDaSessao.configuracao(undefined, { signal }),
            catch: (causa) => causa,
          });
          yield* sessaoValida;
          return retencao.conversasTutorDias * DIA_MS;
        }),
      };
    };
    const mockConfiguracao = criarMockConfiguracao(definidores, saida, partida);
    const clienteConfiguracao = createRouterClient(mockConfiguracao.router, {
      context: { capacidadeServico: null },
    });
    const limiteVideoDaSessao = chamar(() =>
      clienteConfiguracao.minhaConfiguracao({}),
    ).pipe(Effect.map(({ limiteConclusaoVideo }) => limiteConclusaoVideo));
    const privacidade = criarMockPrivacidade(
      resolver,
      (entrada) =>
        createRouterClient(identidade, {
          context: { capacidadeServico: null },
        }).removerTitular(entrada),
      saida,
      (empresaId) =>
        chamar(() => clienteEmpresas.listar()).pipe(
          Effect.map((lista) => lista.some(({ id }) => id === empresaId)),
        ),
      (contexto, registrar) =>
        Effect.scoped(
          iniciarTitular(contexto.usuarioId, contexto.empresaId).pipe(
            Effect.flatMap(registrar),
          ),
        ),
      autenticarTitular,
      consumirTitular,
      celulaExclusao,
      reportarExclusao,
      partida,
    );
    const consentimentoCheckin =
      privacidade.criarRotaConsentimentoCheckin(autenticarTitular);
    const identidade = mockIdentidade.criarRotas(
      privacidade.resolverExclusao,
      (contexto) =>
        privacidade.criarClienteAuditoriaServico(resolver.servico, contexto),
      privacidade.autorizarConfirmacaoExclusao,
      privacidade.prepararConfirmacaoExclusao,
    );
    /**
     * Uma tentativa de serviço por fato: a capacidade vale só enquanto o sinal
     * da entrega não abortar, e é revogada ao fim da tentativa.
     */
    const abrirTentativaServico = (
      servico: ContextoServico,
      signal: AbortSignal,
    ) => {
      const capacidadeServico = {};
      let ativa = true;
      const revogar = () => {
        ativa = false;
      };
      signal.addEventListener("abort", revogar, { once: true });
      const autenticar: ResolvedorContextos["servico"] = (capacidade) =>
        ativa && capacidade === capacidadeServico ? servico : null;
      const contexto = { capacidadeServico };
      const definidoresTentativa = criarDefinidoresInternos({
        ...resolver,
        servico: autenticar,
      });
      const criarAuditoria = (contextoServico: ContextoInicialServico) =>
        privacidade.criarClienteAuditoriaServico(autenticar, contextoServico);
      const vinculo = mockIdentidade.criarRotaVinculoServico(
        autenticar,
        criarAuditoria,
      );
      const criarVinculo = (contextoServico: ContextoInicialServico) =>
        createRouterClient(vinculo, { context: contextoServico });
      const pacote = criarMockPacoteVigentePorFato(
        definidoresTentativa.comServico,
        empresas,
        criarVinculo,
        criarAuditoria,
        autenticar,
      );
      const conteudo = createRouterClient(
        criarRotasConteudoPorFatoMock(
          definidoresTentativa,
          acervo,
          (contextoServico) =>
            createRouterClient(pacote, { context: contextoServico }),
          autenticar,
          criarAuditoria,
        ),
        { context: contexto },
      );
      const encerrar = Effect.sync(() => {
        signal.removeEventListener("abort", revogar);
        revogar();
      });
      return {
        capacidadeServico,
        autenticar,
        contexto,
        definidoresTentativa,
        criarAuditoria,
        criarVinculo,
        conteudo,
        encerrar,
      };
    };
    const falhaRecomendacao = (causa: unknown): FalhaConsumoEventoMock => ({
      _tag: "FalhaRecomendacaoMock",
      causa,
    });
    const recomendacaoMock = criarConsumoRecomendacaoMock(
      saida,
      (evento, signal, confirmar) =>
        Effect.gen(function* () {
          yield* exigirAtivo(signal).pipe(Effect.mapError(falhaRecomendacao));
          const tentativa = abrirTentativaServico(
            { servico: "recomendacao", fato: evento },
            signal,
          );
          const { autenticar, capacidadeServico, contexto } = tentativa;
          const configuracao = createRouterClient(
            criarRotasConfiguracaoPorFatoMock(
              tentativa.definidoresTentativa.comServico,
              mockConfiguracao,
              autenticar,
              tentativa.criarVinculo,
              tentativa.criarAuditoria,
            ),
            { context: contexto },
          );
          const progresso = createRouterClient(
            criarRotasProgressoPorFatoMock(
              tentativa.definidoresTentativa.comServico,
              estado,
              autenticar,
              tentativa.criarVinculo,
              tentativa.criarAuditoria,
            ),
            { context: contexto },
          );
          const lerMarcador = createRouterClient(
            privacidade.criarRotaMarcadorRecomendacao(autenticar),
            { context: contexto },
          );
          yield* Effect.gen(function* () {
            const fontes = yield* Effect.gen(function* () {
              const marcador = yield* chamar(() =>
                lerMarcador(undefined, { signal }),
              );
              if (marcador.situacao === "marcado") return null;
              const lidoCatalogo = yield* chamar(() =>
                tentativa.conteudo.catalogo(undefined, { signal }),
              );
              const atribuicoes = yield* chamar(() =>
                configuracao.atribuicoesRecomendacao(undefined, { signal }),
              );
              const matriculas = yield* chamar(() =>
                progresso.matriculasRecomendacao(undefined, { signal }),
              );
              const auditar = tentativa.criarAuditoria(contexto);
              yield* chamar(() =>
                auditar(leiturasConsumidor.dadosDoAluno, { signal }),
              );
              yield* exigirAtivo(signal);
              const atual = autenticar(capacidadeServico);
              if (
                atual === null ||
                atual.servico !== "recomendacao" ||
                atual.fato !== evento
              )
                return yield* Effect.fail(
                  new CapacidadeServicoRevogadaMock({
                    servico: "recomendacao",
                  }),
                );
              return projetarFontesRecomendacao(
                lidoCatalogo.jornadas,
                atribuicoes,
                matriculas,
              );
            }).pipe(Effect.mapError(falhaRecomendacao));
            if (fontes !== null) yield* confirmar(fontes);
          }).pipe(Effect.ensuring(tentativa.encerrar));
        }),
      (empresaId, usuarioId) => {
        const perfil = perfis.ler(empresaId, usuarioId);
        return perfil.estado === "respondido" ? perfil.perfil : null;
      },
      (empresaId) =>
        regrasDaEmpresa(empresaId).pipe(Effect.mapError(falhaRecomendacao)),
    );
    const consumirPresenca = (
      evento: FatoDoConsumidor<"assincronas", "progresso">,
      signal: AbortSignal,
    ) => {
      const falhaPresenca = (causa: unknown): FalhaConsumoEventoMock => ({
        _tag: "FalhaPresencaProgressoMock",
        causa,
      });
      return Effect.gen(function* () {
        yield* exigirAtivo(signal);
        const tentativa = abrirTentativaServico(
          { servico: "progresso", fato: evento },
          signal,
        );
        yield* Effect.gen(function* () {
          const publicacao = yield* chamar(() =>
            tentativa.conteudo.presenca(undefined, { signal }),
          );
          const aula = publicacao.curso.aulas.find(
            (item) => item.id === evento.payload.aulaId,
          );
          if (aula === undefined)
            return yield* Effect.fail(
              new AulaDaPresencaForaDoCursoMock({
                aulaId: evento.payload.aulaId,
              }),
            );
          yield* exigirAtivo(signal);
          const auditar = tentativa.criarAuditoria(tentativa.contexto);
          yield* estado.aplicarPresenca(evento, (recurso) =>
            Effect.tryPromise(() =>
              auditar({ acao: "leitura_sensivel", recurso }, { signal }),
            ).pipe(Effect.andThen(() => exigirAtivo(signal))),
          );
        }).pipe(Effect.ensuring(tentativa.encerrar));
      }).pipe(Effect.mapError(falhaPresenca));
    };
    const mockPrivacidade = privacidade.router;
    const empresaExiste = (empresaId: EmpresaId) =>
      chamar(() => clienteEmpresas.existe({ empresaId }));
    const arquivosAcervo = new Map<
      ArquivoMidiaId,
      { tipo: "video" | "transcricao"; caminho: string }
    >();
    for (const aula of catalogo.aulas.values()) {
      for (const bloco of aula.publicada.blocos) {
        if (bloco.tipo !== "video") continue;
        arquivosAcervo.set(bloco.arquivoId, {
          tipo: "video",
          caminho: caminhoVideo(aula.slug),
        });
        arquivosAcervo.set(bloco.legendaId, {
          tipo: "transcricao",
          caminho: caminhoLegendas(aula.slug),
        });
      }
    }
    const conteudoDaSessao = (contexto: ContextoAutenticado) => {
      const { autenticada: autenticadaDaSessao } = criarDefinidores(
        {
          autenticado: () => contexto,
          chaveApi: () => null,
          servico: resolver.servico,
        },
        saida,
      );
      const empresasDaSessao = createRouterClient(
        criarMockEmpresas(autenticadaDaSessao, empresas, saida),
        { context: { capacidadeServico: null } },
      );
      return createRouterClient(
        criarLeiturasMockConteudo(
          autenticadaDaSessao,
          acervo,
          pacoteDe(empresasDaSessao),
        ),
        { context: { capacidadeServico: null } },
      );
    };
    /** A decisão do catálogo sobre a mídia, lida pela rota de Conteúdo da sessão. */
    const consultarCatalogo = (
      contexto: ContextoAutenticado,
      arquivosIds: readonly ArquivoMidiaId[],
    ) =>
      Effect.tryPromise({
        try: (signal) =>
          conteudoDaSessao(contexto).autorizarMidia(
            { arquivosIds },
            { signal },
          ),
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
    const autorizarMidia = (
      contexto: ContextoAutenticado,
      arquivoId: ArquivoMidiaId,
    ) =>
      consultarCatalogo(contexto, [arquivoId]).pipe(
        Effect.map((autorizados) =>
          autorizados.has(arquivoId)
            ? ("aprovada" as const)
            : ("negada" as const),
        ),
      );
    const cargaLegendas = yield* carregarLegendasIniciais(lerAcervo, catalogo);
    const midia = criarMidiaMock(
      definidores,
      autorizarMidia,
      resolver.autenticado,
      cookie.ler,
      saida,
      empresaExiste,
      arquivosAcervo,
      cargaLegendas.referencias,
      origem,
      transporte,
      lerAcervo,
    );
    const indiceTutor = criarComposicaoIndiceTutorMock(
      acervo.publicacoesIniciais,
      cargaLegendas.legendas,
      (contexto, autenticar) =>
        criarClientePublicacaoTutorMock(
          acervo,
          resolver,
          autenticar,
          contexto,
          midia.lerArquivoTutor,
          criarNegacaoIndexacao((context) =>
            privacidade.criarClienteAuditoriaServico(autenticar, context),
          ),
        ),
    );
    for (const falha of indiceTutor.diagnosticosTranscricaoInicial) {
      console.error("Falha de transcrição inicial do Tutor mock", falha);
    }
    const clienteMidia = createRouterClient(midia.rotas, {
      context: { capacidadeServico: null },
    });
    const lerMidia =
      (contexto: ContextoAutenticado): Parameters<typeof apresentarAula>[1] =>
      (ids) =>
        Effect.gen(function* () {
          const autorizados = yield* Effect.cached(
            consultarCatalogo(contexto, ids),
          );
          const { autenticada: autenticadaDaSessao } = criarDefinidores(
            {
              autenticado: () => contexto,
              chaveApi: () => null,
              servico: resolver.servico,
            },
            saida,
          );
          const cliente = createRouterClient(
            midia.criarRotas(autenticadaDaSessao, (_, id) =>
              Effect.map(autorizados, (lote) =>
                lote.has(id) ? "aprovada" : "negada",
              ),
            ),
            { context: { capacidadeServico: null } },
          );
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
    const historiaEventos = historiaEventosAoVivo(partida, agendaMetricas);
    const { router: mockEventosAoVivo, excluir: excluirEventos } =
      criarMockEventosAoVivo(
        definidores,
        lerPacoteDaEmpresa,
        saida,
        mockIdentidade.alunoAtivo,
        empresaExiste,
        clienteMidia.verificarGravacao,
        historiaEventos,
      );
    const clienteEventosAoVivo: ClienteContrato["eventosAoVivo"] =
      createRouterClient(mockEventosAoVivo, {
        context: { capacidadeServico: null },
      });

    type AgendaFutura = readonly Awaited<
      ReturnType<ClienteContrato["eventosAoVivo"]["detalhe"]>
    >[];

    /**
     * A agenda que o aluno vê, lida pela rota de Eventos ao vivo: só o que
     * ainda não terminou, com as sessões de cada encontro, em ordem de início.
     */
    const agendaFutura = (agora: Date) =>
      Effect.gen(function* () {
        const resumos = yield* chamar(() => clienteEventosAoVivo.agenda({}));
        const agenda: AgendaFutura = yield* Effect.forEach(
          resumos.filter((resumo) => !eventoEncerrado(resumo, agora.getTime())),
          (resumo) =>
            chamar(() => clienteEventosAoVivo.detalhe({ eventoId: resumo.id })),
          { concurrency: "unbounded" },
        );
        return agenda;
      });
    const agendaFuturaDoAluno = (empresaId: EmpresaId, agora: Date) =>
      Effect.gen(function* () {
        const pacote = lerPacoteDaEmpresa(empresaId);
        if (pacote === undefined) {
          return yield* Effect.fail(
            new ORPCError("NAO_ENCONTRADO", {
              ...errosBase.NAO_ENCONTRADO,
              defined: true,
            }),
          );
        }
        // As rotas de Eventos usam o mesmo ator. A projeção não reutiliza
        // a visibilidade ampliada da plataforma nem troca os papéis do cookie.
        const agenda = yield* agendaFutura(agora);
        const doAluno: AgendaFutura = agenda.flatMap((evento) =>
          eventoNoPacote(pacote, evento, evento.sessoes)
            ? [
                {
                  ...evento,
                  sessoes: evento.sessoes.filter((sessao) =>
                    sessaoNoPacote(pacote, sessao),
                  ),
                },
              ]
            : [],
        );
        return doAluno;
      });

    const semSessoes = ({
      sessoes: _sessoes,
      ...resumo
    }: AgendaFutura[number]): EventoAoVivoResumo => resumo;

    const usuarioDe = (empresaId: EmpresaId, usuarioId: UsuarioId) =>
      Effect.map(
        estado.aluno(empresaId, usuarioId),
        ({ usuario }): PessoaMock => usuario,
      );

    const jornadaDe = (curso: CursoCatalogo) => {
      const jornada = catalogo.jornadas.find(
        (item) => item.id === curso.base.jornadaId,
      );
      return jornada === undefined
        ? Effect.fail(
            new JornadaAusenteMock({ jornadaId: curso.base.jornadaId }),
          )
        : Effect.succeed(jornada);
    };

    const cursosVisiveis = (usuario: PessoaMock) =>
      estado.cursosDaEmpresa(usuario.empresaId);

    const cursoVisivel = (usuario: PessoaMock, cursoId: CursoId) =>
      Effect.map(cursosVisiveis(usuario), (cursos) =>
        cursos.find((curso) => curso.base.id === cursoId),
      );

    /** A aula e o curso dela, quando o curso está no pacote de quem lê. */
    const aulaVisivel = (usuario: PessoaMock, aulaId: AulaId) =>
      Effect.gen(function* () {
        const aula = catalogo.aulas.get(aulaId);
        if (aula === undefined) return undefined;
        const curso = yield* cursoVisivel(usuario, aula.cursoId);
        return curso === undefined ? undefined : { aula, curso };
      });

    const decisaoAtual = (usuario: PessoaMock, agora: Date) =>
      Effect.gen(function* () {
        const visiveis = yield* cursosVisiveis(usuario);
        const jornadas = catalogo.jornadas.flatMap((jornada) => {
          const cursos = visiveis
            .filter(({ base }) => base.jornadaId === jornada.id)
            .map(({ base }) => {
              const { descricao, objetivos, modulos, ...resumo } = base;
              return { ...resumo, encontro: null };
            });
          return cursos.length === 0 ? [] : [{ jornada, cursos }];
        });
        const atribuicoes = resolverAtribuicoesRecomendacao(
          mockConfiguracao.candidatos({
            empresaId: usuario.empresaId,
            alunoId: usuario.id,
            recorte: null,
          }),
          agora.getTime(),
        );
        const { matriculas } = yield* estado.paraRecomendacao(
          usuario.empresaId,
          usuario.id,
        );
        const fontes = projetarFontesRecomendacao(
          jornadas,
          atribuicoes,
          matriculas,
        );
        const perfil = perfis.ler(usuario.empresaId, usuario.id);
        return decidirRecomendacao({
          ...fontes,
          perfil: perfil.estado === "respondido" ? perfil.perfil : null,
          regras: yield* regrasDaEmpresa(usuario.empresaId),
          sinais: recomendacaoMock.sinais(usuario.empresaId, usuario.id),
          agora: agora.toISOString(),
        });
      });
    const inicio = (usuario: PessoaMock, agenda: AgendaFutura, agora: Date) =>
      Effect.gen(function* () {
        const visiveis = yield* cursosVisiveis(usuario);
        const registros = yield* estado.registros(
          usuario.empresaId,
          usuario.id,
        );
        const decisao = yield* decisaoAtual(usuario, agora);

        const { matriculas } = yield* estado.aluno(
          usuario.empresaId,
          usuario.id,
        );
        const cursosParaContinuar = visiveis.filter((curso) => {
          const matricula = matriculas.get(curso.base.id);
          return matricula === undefined || matricula.concluidaEm === null;
        });
        const candidatos = yield* Effect.forEach(cursosParaContinuar, (curso) =>
          Effect.map(
            estado.resumoCurso(usuario.empresaId, usuario.id, curso),
            (progresso) => {
              const [parcial] = curso.aulas
                .flatMap((aula) => {
                  const registro = registros.get(aula.resumo.id);
                  return registro !== undefined &&
                    registro.situacao === "em_andamento"
                    ? [{ aula, quando: registro.atualizadaEm.getTime() }]
                    : [];
                })
                .sort((a, b) => b.quando - a.quando);
              const proxima =
                parcial === undefined
                  ? curso.aulas.find(
                      (aula) =>
                        registros.get(aula.resumo.id)?.situacao !== "concluida",
                    )
                  : parcial.aula;
              return progresso.ultimaAtividadeEm === null ||
                proxima === undefined
                ? []
                : [
                    {
                      aula: proxima,
                      quando: Date.parse(progresso.ultimaAtividadeEm),
                    },
                  ];
            },
          ),
        );
        const [continuarCandidato] = candidatos
          .flat()
          .sort((a, b) => b.quando - a.quando);
        const continuarAula =
          continuarCandidato === undefined
            ? undefined
            : continuarCandidato.aula;

        const [proximo] = agenda;
        const encontro =
          proximo === undefined ? undefined : semSessoes(proximo);
        const nomeDaEmpresa =
          encontro === undefined
            ? null
            : yield* estado.nomeDaEmpresa(usuario.empresaId);

        return {
          obrigatorios: decisao.obrigatorios,
          continuar:
            continuarAula === undefined
              ? null
              : {
                  aulaId: continuarAula.resumo.id,
                  cursoId: continuarAula.cursoId,
                  origem: ORIGEM_PROGRESSO,
                },
          proximoEvento:
            encontro === undefined || nomeDaEmpresa === null
              ? null
              : {
                  evento: encontro,
                  origem: {
                    camada: "empresa",
                    definidaPor: nomeDaEmpresa,
                    textoVisivel: null,
                  },
                },
          recomendados: decisao.recomendados.slice(0, MAXIMO_RECOMENDADOS),
        } satisfies InicioAdministrativo;
      });

    const projetarInicioAdministrativo = (usuario: PessoaMock, agora: Date) =>
      Effect.gen(function* () {
        const agenda = yield* agendaFuturaDoAluno(usuario.empresaId, agora);
        return yield* inicio(usuario, agenda, agora);
      });
    const projetarInicio = (usuario: PessoaMock, agora: Date) =>
      Effect.gen(function* () {
        const base = yield* projetarInicioAdministrativo(usuario, agora);
        const progresso = yield* estado.paraRecomendacao(
          usuario.empresaId,
          usuario.id,
        );
        const registros = new Map(
          progresso.aulas.map((aula) => [aula.aulaId, aula]),
        );
        const reflexoes = new Set(progresso.aulasComReflexao);
        const lembrete = (yield* cursosVisiveis(usuario))
          .flatMap((curso) => curso.aulas)
          .flatMap((aula) => {
            const registro = registros.get(aula.resumo.id);
            const acao = acaoDoAplique(aula);
            if (
              registro === undefined ||
              registro.concluidaEm === null ||
              acao === null ||
              reflexoes.has(aula.resumo.id) ||
              agora.getTime() - Date.parse(registro.concluidaEm) >
                JANELA_LEMBRETE_DIAS * DIA_MS
            ) {
              return [];
            }
            return [{ aula, acao, quando: Date.parse(registro.concluidaEm) }];
          })
          .sort((a, b) => b.quando - a.quando)[0];
        return {
          ...base,
          lembreteReflexao:
            lembrete === undefined
              ? null
              : {
                  aulaId: lembrete.aula.resumo.id,
                  cursoId: lembrete.aula.cursoId,
                  acao: lembrete.acao,
                  origem: ORIGEM_PROGRESSO,
                },
        };
      });
    const projetarOrdem = (usuario: PessoaMock, agora: Date) =>
      Effect.map(decisaoAtual(usuario, agora), ({ catalogo: ordem }) => ordem);

    const pacoteVigentePorFato = criarMockPacoteVigentePorFato(
      definidores.comServico,
      empresas,
      (contexto) =>
        createRouterClient(identidade.vinculoPorFato, { context: contexto }),
      (contexto) =>
        privacidade.criarClienteAuditoriaServico(resolver.servico, contexto),
      resolver.servico,
    );
    const negarIndexacao = criarNegacaoIndexacao((context) =>
      privacidade.criarClienteAuditoriaServico(resolver.servico, context),
    );
    const conteudoPublicacaoServico = criarRotasPublicacaoServicoMock(
      definidores,
      acervo,
      negarIndexacao,
    );
    const composicao = {
      identidade: {
        ...identidade,
        chavesApi: chavesApi.criarRotas(definidores),
        membrosDaEmpresa: criarRotaMembrosDaEmpresaMock(
          autenticada,
          mockIdentidade.pessoas,
          saida,
          perfis.ler,
        ),
      },
      empresas: {
        ...mockEmpresas,
        pacoteVigentePorFato,
      },
      configuracao: mockConfiguracao.router,
      progressoServico: criarRotasProgressoPorFatoMock(
        definidores.comServico,
        estado,
        resolver.servico,
        (context) => createRouterClient(identidade.vinculoPorFato, { context }),
        (context) =>
          privacidade.criarClienteAuditoriaServico(resolver.servico, context),
      ),
      configuracaoServico: criarRotasConfiguracaoPorFatoMock(
        definidores.comServico,
        mockConfiguracao,
        resolver.servico,
        (context) => createRouterClient(identidade.vinculoPorFato, { context }),
        (context) =>
          privacidade.criarClienteAuditoriaServico(resolver.servico, context),
      ),
      privacidade: mockPrivacidade,
      privacidadeServico: {
        marcadorRecomendacao: privacidade.criarRotaMarcadorRecomendacao(
          resolver.servico,
        ),
      },
      eventosAoVivo: mockEventosAoVivo,
      ...mockConteudo,
      conteudoFatoServico: criarRotasConteudoPorFatoMock(
        definidores,
        acervo,
        (context) => createRouterClient(pacoteVigentePorFato, { context }),
        resolver.servico,
        (context) =>
          privacidade.criarClienteAuditoriaServico(resolver.servico, context),
      ),
      conteudoPublicacaoServico,
      midiaTutorServico: criarRotasMidiaTutorServicoMock(
        definidores,
        (context, signal) =>
          createRouterClient(conteudoPublicacaoServico.aulaAtual, { context })(
            undefined,
            signal === undefined ? {} : { signal },
          ),
        midia.lerArquivoTutor,
        negarIndexacao,
      ),
      qualidadeTutor: criarMockQualidadeTutor(definidores),
      tutor: criarRotasTutorMock(definidores, saida, {
        situacaoIndexacaoAula: indiceTutor.situacaoIndexacaoAula,
        mascarar: (contexto, texto) =>
          Effect.sync(() => {
            const mascara = privacidade.mascararNaEmpresa(
              contexto.empresaId,
              texto,
            );
            return {
              texto: mascara.texto,
              houveMascara: mascara.tiposMascarados.length > 0,
            };
          }),
        prepararContexto: prepararContextoTutor,
      }),
      integracoes: criarMockIntegracoes(definidores, saida),
      bemEstar: criarMockBemEstar(definidores, {
        questionario,
        lerBemEstarLigado: mockConfiguracao.lerBemEstarLigado,
        saida,
        autenticarTitular,
        consumirTitular,
        executarCheckin: (contexto, consentimentoId, confirmar) =>
          Effect.scoped(
            Effect.gen(function* () {
              const capacidade = yield* iniciarTitular(
                contexto.usuarioId,
                contexto.empresaId,
              );
              const verificar = createRouterClient(consentimentoCheckin, {
                context: { capacidadeTransacao: capacidade },
              });
              saida.registrar(contexto.empresaId, new Date(), {
                tipo: "auditoria.registro_solicitado",
                payload: {
                  usuarioId: contexto.usuarioId,
                  acao: "leitura_sensivel",
                  recurso:
                    verificarConsentimentoCheckinTransacional[marcaAuditoria]
                      .recurso,
                },
              });
              const autorizado = yield* Effect.tryPromise((signal) =>
                verificar({ consentimentoId }, { signal }),
              ).pipe(Effect.timeout("5 seconds"));
              if (!autorizado) return { estado: "sem_consentimento" } as const;
              return {
                estado: "confirmado",
                resultado: yield* confirmar(capacidade),
              } as const;
            }),
          ),
      }),
      notificacoes: yield* criarMockNotificacoes(
        definidores,
        {
          saida,
          alunosElegiveis: (empresaId, evento) =>
            Effect.gen(function* () {
              const pacote = lerPacoteDaEmpresa(empresaId);
              if (pacote === undefined)
                return yield* Effect.fail(
                  new ORPCError("NAO_ENCONTRADO", {
                    ...errosBase.NAO_ENCONTRADO,
                    defined: true,
                  }),
                );
              const sessoes = historiaEventos.sessoes.flatMap((item) =>
                item.empresaId === empresaId &&
                item.sessao.eventoId === evento.id
                  ? [item.sessao]
                  : [],
              );
              return eventoNoPacote(pacote, evento, sessoes)
                ? mockIdentidade.alunosDaEmpresa(empresaId)
                : [];
            }),
          comDadosDeEntrega: (evento, signal, consumir) =>
            Effect.gen(function* () {
              yield* exigirAtivo(signal);
              const tentativa = abrirTentativaServico(
                { servico: "notificacoes", fato: evento },
                signal,
              );
              yield* Effect.gen(function* () {
                const auditar = tentativa.criarAuditoria(tentativa.contexto);
                yield* chamar(() =>
                  auditar(leiturasConsumidor.dadosDeEntrega, { signal }),
                );
                yield* exigirAtivo(signal);
                yield* consumir(tentativa.conteudo.lembretePorConclusao);
              }).pipe(Effect.ensuring(tentativa.encerrar));
            }).pipe(
              Effect.mapError((causa): FalhaConsumoEventoMock => ({
                _tag: "FalhaNotificacoesMock",
                causa,
              })),
            ),
          eventosAoVivo: clienteEventosAoVivo,
        },
        historiaEventos,
      ),
      midia: midia.rotas,
      metricas: {
        dashboard: autenticada(contrato.metricas.dashboard).handler(
          ({ input, context, errors }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                const empresaId = empresaDoDashboard(context, input.empresaId);
                if (empresaId === null) {
                  return yield* Effect.fail(errors.SEM_PERMISSAO());
                }
                return calcularDashboardMock(
                  empresaId,
                  input,
                  context.papeis.includes("plataforma"),
                  dadosMetricas,
                );
              }),
            ),
        ),
      },
      conteudo: {
        ...criarLeiturasMockConteudo(autenticada, acervo, lerPacoteConteudo),
        aula: autenticada(contrato.conteudo.aula).handler(
          ({ input, context, errors, signal }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                const usuario = yield* usuarioDe(
                  context.empresaId,
                  context.usuarioId,
                );
                const visivel = yield* aulaVisivel(usuario, input.aulaId);
                if (visivel === undefined)
                  return yield* Effect.fail(errors.NAO_ENCONTRADO());
                const { aula, curso } = visivel;
                const anterior = curso.aulas[aula.posicaoNoCurso - 1];
                const proxima = curso.aulas[aula.posicaoNoCurso + 1];
                const apresentada = yield* apresentarAula(
                  aula.publicada,
                  lerMidia(context),
                );
                return {
                  aula: apresentada,
                  curso: {
                    id: curso.base.id,
                    titulo: curso.base.titulo,
                    modulos: curso.base.modulos,
                    jornada: yield* jornadaDe(curso),
                  },
                  modulo: {
                    id: aula.moduloId,
                    titulo: aula.moduloTitulo,
                    posicao: aula.moduloPosicao,
                  },
                  anterior: anterior === undefined ? null : anterior.resumo,
                  proxima: proxima === undefined ? null : proxima.resumo,
                };
              }),
              { signal },
            ),
        ),
      },
      progresso: {
        doAluno: criarRotaProgressoDoAluno(autenticada, estado, saida),
        paraRecomendacao: autenticada(
          contrato.progresso.paraRecomendacao,
        ).handler(({ context, errors, signal }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* autorizarProgresso(
                context,
                "paraRecomendacao",
                null,
                errors,
              );
              return yield* estado.paraRecomendacao(
                context.empresaId,
                context.usuarioId,
              );
            }),
            { signal },
          ),
        ),
        matricular: autenticada(contrato.progresso.matricular).handler(
          ({ input, context, errors }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                yield* autorizarProgresso(context, "matricular", null, errors);
                const usuario = yield* usuarioDe(
                  context.empresaId,
                  context.usuarioId,
                );
                const curso = yield* cursoVisivel(usuario, input.cursoId);
                if (curso === undefined)
                  return yield* Effect.fail(errors.NAO_ENCONTRADO());
                const limiteVideo = yield* limiteVideoDaSessao;
                yield* estado.matricular(
                  context.empresaId,
                  usuario.id,
                  curso,
                  new Date(),
                );
                return yield* estado.progressoCurso(
                  context.empresaId,
                  usuario.id,
                  curso,
                  limiteVideo,
                );
              }),
            ),
        ),
        meu: autenticada(contrato.progresso.meu).handler(
          ({ context, errors, signal }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                yield* autorizarProgresso(context, "meu", null, errors);
                const usuario = yield* usuarioDe(
                  context.empresaId,
                  context.usuarioId,
                );
                const agora = new Date();
                const limiteVideo = yield* limiteVideoDaSessao;
                const progressos = yield* Effect.forEach(
                  yield* cursosVisiveis(usuario),
                  (curso) =>
                    estado.progressoCurso(
                      context.empresaId,
                      usuario.id,
                      curso,
                      limiteVideo,
                    ),
                );
                const cursos = progressos.filter(
                  (progresso) => progresso.matricula !== null,
                );
                const registros = yield* estado.registros(
                  context.empresaId,
                  usuario.id,
                );
                const minutosEstudados = [...registros.entries()].reduce(
                  (total, [aulaId, registro]) => {
                    const aula = catalogo.aulas.get(aulaId);
                    return registro.situacao === "concluida" &&
                      aula !== undefined
                      ? total + aula.resumo.duracaoMinutos
                      : total;
                  },
                  0,
                );
                const aluno = yield* estado.aluno(
                  context.empresaId,
                  usuario.id,
                );
                return {
                  totais: {
                    aulasConcluidas: [...registros.values()].filter(
                      (registro) => registro.situacao === "concluida",
                    ).length,
                    cursosConcluidos: cursos.filter((progresso) => {
                      const matricula = aluno.matriculas.get(progresso.cursoId);
                      return (
                        matricula !== undefined &&
                        matricula.concluidaEm !== null
                      );
                    }).length,
                    minutosEstudados,
                  },
                  metaSemanal: yield* estado.metaSemanal(
                    context.empresaId,
                    usuario.id,
                    agora,
                  ),
                  cursos,
                  certificados: [...aluno.certificados].reverse(),
                };
              }),
              { signal },
            ),
        ),
        minhasReflexoes: autenticada(
          contrato.progresso.minhasReflexoes,
        ).handler(({ input: { aulaId, ...pagina }, context, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              const permitido = context.papeis.includes("aluno");
              const aluno = permitido
                ? yield* estado.aluno(context.empresaId, context.usuarioId)
                : null;
              saida.registrar(context.empresaId, new Date(), {
                tipo: "auditoria.registro_solicitado",
                payload: {
                  usuarioId: context.usuarioId,
                  acao: permitido ? "leitura_sensivel" : "acesso_negado",
                  recurso: "progresso.minhasReflexoes",
                },
              });
              if (aluno === null)
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              return paginar(
                aluno.reflexoes.filter(
                  (reflexao) => aulaId === null || reflexao.aulaId === aulaId,
                ),
                (reflexao) => ({
                  instante: reflexao.enviadaEm,
                  id: reflexao.id,
                }),
                pagina,
              );
            }),
          ),
        ),
        doCurso: autenticada(contrato.progresso.doCurso).handler(
          ({ input, context, errors, signal }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                yield* autorizarProgresso(context, "doCurso", null, errors);
                const usuario = yield* usuarioDe(
                  context.empresaId,
                  context.usuarioId,
                );
                const curso = yield* cursoVisivel(usuario, input.cursoId);
                if (curso === undefined)
                  return yield* Effect.fail(errors.NAO_ENCONTRADO());
                const limiteVideo = yield* limiteVideoDaSessao;
                const progresso = yield* estado.progressoCurso(
                  context.empresaId,
                  usuario.id,
                  curso,
                  limiteVideo,
                );
                const aluno = yield* estado.aluno(
                  context.empresaId,
                  usuario.id,
                );
                const [certificado] = aluno.certificados.flatMap((item) =>
                  item.tipo === "curso" && item.cursoId === input.cursoId
                    ? [item]
                    : [],
                );
                return {
                  ...progresso,
                  certificado:
                    certificado === undefined
                      ? null
                      : {
                          tipo: certificado.tipo,
                          id: certificado.id,
                          cursoId: certificado.cursoId,
                          emitidoEm: certificado.emitidoEm,
                          codigoSelo: certificado.codigoSelo,
                        },
                };
              }),
              { signal },
            ),
        ),
        daAula: autenticada(contrato.progresso.daAula).handler(
          ({ input, context, errors, signal }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                yield* autorizarProgresso(
                  context,
                  "daAula",
                  input.titular,
                  errors,
                );
                const visivel = yield* aulaVisivel(
                  yield* usuarioDe(context.empresaId, context.usuarioId),
                  input.aulaId,
                );
                if (visivel === undefined)
                  return yield* Effect.fail(errors.NAO_ENCONTRADO());
                const { aula } = visivel;
                if (aula.publicada.tipo !== "video") {
                  return yield* estado.progressoAulaSemVideo(
                    context.empresaId,
                    context.usuarioId,
                    aula.resumo.id,
                    aula.publicada.tipo,
                  );
                }
                const limiteVideo = yield* limiteVideoDaSessao;
                return yield* estado.progressoAula(
                  context.empresaId,
                  context.usuarioId,
                  aula,
                  limiteVideo,
                );
              }),
              { signal },
            ),
        ),
        concluirAulaTexto: autenticada(
          contrato.progresso.concluirAulaTexto,
        ).handler(({ input, context, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* autorizarProgresso(
                context,
                "concluirAulaTexto",
                null,
                errors,
              );
              const visivel = yield* aulaVisivel(
                yield* usuarioDe(context.empresaId, context.usuarioId),
                input.aulaId,
              );
              if (visivel === undefined)
                return yield* Effect.fail(errors.NAO_ENCONTRADO());
              const { aula, curso } = visivel;
              if (aula.publicada.tipo !== "texto") {
                return yield* Effect.fail(
                  errors.CONFLITO({
                    message: "Só aulas de texto são concluídas diretamente",
                  }),
                );
              }
              const certificadosEmitidos = yield* estado.concluirTexto(
                context.empresaId,
                context.usuarioId,
                curso,
                aula,
                new Date(),
              );
              return {
                progresso: yield* estado.progressoAulaSemVideo(
                  context.empresaId,
                  context.usuarioId,
                  aula.resumo.id,
                  "texto",
                ),
                certificadosEmitidos,
              };
            }),
          ),
        ),
        registrarAvancoVideo: autenticada(
          contrato.progresso.registrarAvancoVideo,
        ).handler(({ input, context, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* autorizarProgresso(
                context,
                "registrarAvancoVideo",
                input.titular,
                errors,
              );
              const visivel = yield* aulaVisivel(
                yield* usuarioDe(context.empresaId, context.usuarioId),
                input.aulaId,
              );
              if (visivel === undefined)
                return yield* Effect.fail(errors.NAO_ENCONTRADO());
              const { aula, curso } = visivel;
              if (aula.publicada.tipo !== "video") {
                return yield* Effect.fail(
                  errors.CONFLITO({
                    message: "Só aulas de vídeo têm avanço de reprodução",
                  }),
                );
              }
              const limiteVideo = yield* limiteVideoDaSessao;
              const certificadosEmitidos = yield* estado.registrarVideo(
                context.empresaId,
                context.usuarioId,
                curso,
                aula,
                input.posicaoSegundos,
                input.trechos,
                new Date(),
                limiteVideo,
              );
              return {
                progresso: yield* estado.progressoAula(
                  context.empresaId,
                  context.usuarioId,
                  aula,
                  limiteVideo,
                ),
                certificadosEmitidos,
              };
            }),
          ),
        ),
        enviarReflexao: autenticada(contrato.progresso.enviarReflexao).handler(
          ({ input, context, errors }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                yield* autorizarProgresso(
                  context,
                  "enviarReflexao",
                  null,
                  errors,
                );
                const visivel = yield* aulaVisivel(
                  yield* usuarioDe(context.empresaId, context.usuarioId),
                  input.aulaId,
                );
                if (visivel === undefined)
                  return yield* Effect.fail(errors.NAO_ENCONTRADO());
                const mascara = privacidade.mascararNaEmpresa(
                  context.empresaId,
                  input.texto,
                );
                return yield* estado.enviarReflexao(
                  context.empresaId,
                  context.usuarioId,
                  visivel.aula,
                  mascara.texto,
                  new Date(),
                );
              }),
            ),
        ),
        definirMetaSemanal: autenticada(
          contrato.progresso.definirMetaSemanal,
        ).handler(({ input, context, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* autorizarProgresso(
                context,
                "definirMetaSemanal",
                null,
                errors,
              );
              yield* estado.definirMeta(
                context.empresaId,
                context.usuarioId,
                input.aulasPorSemana,
              );
              return yield* estado.metaSemanal(
                context.empresaId,
                context.usuarioId,
                new Date(),
              );
            }),
          ),
        ),
        selo: publica(contrato.progresso.selo).handler(
          ({ input, errors, signal }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                const selo = estado.selo(input.codigoSelo);
                if (selo === undefined)
                  return yield* Effect.fail(errors.NAO_ENCONTRADO());
                return selo;
              }),
              { signal },
            ),
        ),
      },
      recomendacao: {
        ...criarRotasVisaoAluno(autenticada, {
          aluno: (empresaId, usuarioId) =>
            mockIdentidade.alunoAtivo(empresaId, usuarioId)
              ? usuarioDe(empresaId, usuarioId)
              : Effect.succeed(undefined),
          inicio: projetarInicioAdministrativo,
          ordemCatalogo: projetarOrdem,
          saida,
        }),
        inicio: autenticada(contrato.recomendacao.inicio).handler(
          ({ context, errors }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                yield* exigirAlunoRecomendacao(context, "inicio", errors);
                return yield* projetarInicio(
                  yield* usuarioDe(context.empresaId, context.usuarioId),
                  new Date(),
                );
              }),
            ),
        ),
        ordemCatalogo: autenticada(contrato.recomendacao.ordemCatalogo).handler(
          ({ context, errors }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                yield* exigirAlunoRecomendacao(
                  context,
                  "ordemCatalogo",
                  errors,
                );
                return yield* projetarOrdem(
                  yield* usuarioDe(context.empresaId, context.usuarioId),
                  new Date(),
                );
              }),
            ),
        ),
        perfilInicial: autenticada(contrato.recomendacao.perfilInicial).handler(
          ({ context, errors }) =>
            Effect.runPromise(
              exigirAlunoRecomendacao(context, "perfilInicial", errors).pipe(
                Effect.map(() =>
                  perfis.ler(context.empresaId, context.usuarioId),
                ),
              ),
            ),
        ),
        responderPerfilInicial: autenticada(
          contrato.recomendacao.responderPerfilInicial,
        ).handler(({ context, input, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* exigirAlunoRecomendacao(
                context,
                "responderPerfilInicial",
                errors,
              );
              const usuario = yield* usuarioDe(
                context.empresaId,
                context.usuarioId,
              );
              return yield* perfis
                .responder(
                  context.empresaId,
                  usuario.id,
                  input,
                  yield* cursosVisiveis(usuario),
                  yield* regrasDaEmpresa(usuario.empresaId),
                )
                .pipe(
                  Effect.catchTag(
                    "RegraRecomendacaoIndisponivelMock",
                    (cause) =>
                      Effect.fail(
                        errors.REGRA_RECOMENDACAO_INDISPONIVEL({ cause }),
                      ),
                  ),
                );
            }),
          ),
        ),
      },
    };
    const { tutor, bemEstar, notificacoes, ...rotas } = composicao;
    const titularAtivo = privacidade.criarRotaTitularAtivo(autenticarTitular);
    const consumirConclusao = (
      evento: FatoDoConsumidor<"assincronas", "bemEstar">,
      signal: AbortSignal,
    ) =>
      Effect.scoped(
        Effect.gen(function* () {
          yield* exigirAtivo(signal);
          const { usuarioId } = evento.payload;
          const capacidade = yield* iniciarTitular(usuarioId, evento.empresa);
          yield* exigirAtivo(signal);
          const auditoria = saida.registrar(evento.empresa, new Date(), {
            tipo: "auditoria.registro_solicitado",
            payload: {
              usuarioId,
              acao: "leitura_sensivel",
              recurso:
                verificarTitularAtivoTransacional[marcaAuditoria].recurso,
            },
          });
          const registro = yield* auditoria.conclusao;
          if (registro.estado === "falha_de_consumidor")
            return yield* Effect.fail(registro.falhas);
          const verificar = createRouterClient(titularAtivo, {
            context: { capacidadeTransacao: capacidade },
          });
          const ativo = yield* chamar(() => verificar(undefined, { signal }));
          yield* exigirAtivo(signal);
          if (!consumirTitular(capacidade))
            return yield* new CapacidadeTitularInvalidaMock({ usuarioId });
          if (ativo) bemEstar.consumir(evento);
        }),
      ).pipe(
        Effect.mapError((causa): FalhaConsumoEventoMock => ({
          _tag: "FalhaConclusaoBemEstarMock",
          causa,
        })),
      );
    const consumidores: ConsumidoresMock = Object.freeze({
      sincronas: Object.freeze({
        progresso: assinarSincrono("progresso", {
          "usuario.criado": atualizarCadastro,
          "privacidade.exclusao_solicitada": atualizarCadastro,
        }),
        privacidade: assinarSincrono("privacidade", {
          "usuario.removido": privacidade.consumirRemocao,
          "auditoria.registro_solicitado": privacidade.consumirAuditoria,
        }),
        recomendacao: assinarSincrono("recomendacao", {
          "usuario.removido": recomendacaoMock.excluir,
          "privacidade.exclusao_solicitada": recomendacaoMock.excluir,
        }),
        eventosAoVivo: assinarSincrono("eventosAoVivo", {
          "privacidade.exclusao_solicitada": excluirEventos,
        }),
        tutor: assinarSincrono("tutor", {
          "privacidade.exclusao_solicitada": tutor.excluir,
        }),
        bemEstar: assinarSincrono("bemEstar", {
          "privacidade.exclusao_solicitada": bemEstar.consumir,
          "usuario.removido": bemEstar.consumir,
        }),
        notificacoes: assinarSincrono("notificacoes", {
          "privacidade.exclusao_solicitada": notificacoes.excluir,
        }),
      }),
      assincronas: Object.freeze({
        bemEstar: assinarAssincrono("bemEstar", {
          "trilha.concluida": consumirConclusao,
        }),
        recomendacao: assinarAssincrono("recomendacao", {
          "configuracao.alterada": recomendacaoMock.consumir,
          "matricula.criada": recomendacaoMock.consumir,
          "aula.concluida": recomendacaoMock.consumir,
          "curso.concluido": recomendacaoMock.consumir,
          "trilha.concluida": recomendacaoMock.consumir,
          "sinal.recebido": recomendacaoMock.consumir,
        }),
        progresso: assinarAssincrono("progresso", {
          "presenca.registrada": consumirPresenca,
        }),
        tutor: assinarAssincrono("tutor", {
          "aula.publicada": indiceTutor.consumir,
          "documento_apoio.publicado": indiceTutor.consumir,
        }),
        notificacoes: assinarAssincrono("notificacoes", {
          "evento.agendado": notificacoes.consumir,
          "inscricao.confirmada": notificacoes.consumir,
          "aula.concluida": notificacoes.consumir,
          "prioridade.definida": notificacoes.consumir,
        }),
      }),
    });
    for (const evento of saida.eventos) {
      const sincrona = consumidores.sincronas.bemEstar.selecionar(evento);
      if (sincrona !== null) {
        const efeito = sincrona();
        if (efeito !== undefined) yield* efeito;
      }
      const assincrona = consumidores.assincronas.bemEstar.selecionar(evento);
      if (assincrona !== null) {
        const tentativa = new AbortController();
        yield* assincrona
          .consumir(tentativa.signal)
          .pipe(
            Effect.timeout("8 seconds"),
            Effect.ensuring(Effect.sync(() => tentativa.abort())),
          );
      }
    }
    const roteador = {
      ...rotas,
      tutor: tutor.router,
      bemEstar: bemEstar.router,
      notificacoes: notificacoes.router,
    };
    return {
      roteador: implement(contrato)
        .$context<ContextoInicialServico>()
        .router(roteador),
      receberUpload: midia.receberUpload,
      receberLeitura: midia.receberLeitura,
      diagnosticosTranscricaoInicial:
        indiceTutor.diagnosticosTranscricaoInicial,
      criarRotaVinculoServico: (autenticar: ResolvedorContextos["servico"]) =>
        mockIdentidade.criarRotaVinculoServico(autenticar, (contexto) =>
          privacidade.criarClienteAuditoriaServico(autenticar, contexto),
        ),
      criarClienteAuditoriaServico: privacidade.criarClienteAuditoriaServico,
    };
  });

export const criarMockHttp = (
  arquivos: ArquivosConteudo,
  demonstracao: DemonstracaoMock,
  origem: string,
  lerAcervo: Parameters<typeof carregarLegendasIniciais>[0],
  ...contas: [] | [readonly UsuarioMock[]]
) =>
  Effect.gen(function* () {
    const { AsyncLocalStorage } = yield* Effect.tryPromise({
      try: () => import("node:async_hooks"),
      catch: (cause) =>
        new FalhaCargaModuloMock({ modulo: "node:async_hooks", cause }),
    });
    const requisicoes = new AsyncLocalStorage<{
      token: string | null;
      chave: string | null;
      cookie: string | null;
    }>();
    const origemPublica = new URL(origem);
    const nome = "mind_mock_sessao";
    const atributos = `Path=/; HttpOnly; SameSite=Strict${origemPublica.protocol === "https:" ? "; Secure" : ""}`;
    const instancia = yield* criarMockComUpload(
      arquivos,
      demonstracao,
      {
        // Fora de uma requisição HTTP não há cookie nem cabeçalho de chave.
        ler: () => {
          const requisicao = requisicoes.getStore();
          return requisicao === undefined ? null : requisicao.token;
        },
        gravar: (token) =>
          Effect.suspend(() => {
            const requisicao = requisicoes.getStore();
            if (requisicao === undefined)
              return Effect.fail(new CookieIndisponivelMock());
            requisicao.token = token;
            requisicao.cookie =
              token === null
                ? `${nome}=; Max-Age=0; ${atributos}`
                : `${nome}=${encodeURIComponent(token)}; ${atributos}`;
            return Effect.void;
          }),
      },
      () => null,
      () => {
        const requisicao = requisicoes.getStore();
        return requisicao === undefined ? null : requisicao.chave;
      },
      origem,
      "http",
      lerAcervo,
      ...contas,
    );
    const { RPCHandler } = yield* Effect.tryPromise({
      try: () => import("@orpc/server/fetch"),
      catch: (cause) =>
        new FalhaCargaModuloMock({ modulo: "@orpc/server/fetch", cause }),
    });
    const rpc = new RPCHandler(instancia.roteador);
    const executar = (
      pedido: Request,
      url: URL,
      requisicao: { readonly cookie: string | null },
    ) =>
      Effect.gen(function* () {
        if (url.pathname.startsWith("/midia/mock/upload/"))
          return yield* chamar(() => instancia.receberUpload(pedido));
        const resultado = yield* chamar(() =>
          rpc.handle(pedido, {
            prefix: "/rpc",
            context: { capacidadeServico: null },
          }),
        );
        if (!resultado.matched) return new Response(null, { status: 404 });
        const headers = new Headers(resultado.response.headers);
        headers.set("cache-control", "no-store");
        if (requisicao.cookie !== null)
          headers.append("set-cookie", requisicao.cookie);
        return new Response(resultado.response.body, {
          status: resultado.response.status,
          headers,
        });
      });
    /** Fronteira com o servidor HTTP do hospedeiro, que pede uma Promise. */
    const atender = (pedido: Request) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const url = new URL(pedido.url);
          if (url.origin !== origemPublica.origin)
            return new Response(null, { status: 404 });
          if (url.pathname === "/midia/mock")
            return instancia.receberLeitura(pedido);
          const campo = pedido.headers
            .get("cookie")
            ?.split(";")
            .map((item) => item.trim())
            .find((item) => item.startsWith(`${nome}=`));
          const decodificacao =
            campo === undefined
              ? Result.succeed(null)
              : yield* Effect.result(
                  Effect.try({
                    try: () => decodeURIComponent(campo.slice(nome.length + 1)),
                    catch: (causa) => causa,
                  }),
                );
          if (Result.isFailure(decodificacao)) {
            if (decodificacao.failure instanceof URIError)
              return new Response(null, { status: 400 });
            return yield* Effect.fail(decodificacao.failure);
          }
          const requisicao: {
            token: string | null;
            chave: string | null;
            cookie: string | null;
          } = {
            token: decodificacao.success,
            chave: pedido.headers.get("x-api-key"),
            cookie: null,
          };
          // O contexto da requisição vale para tudo o que o handler rodar.
          return yield* chamar(() =>
            requisicoes.run(requisicao, () =>
              Effect.runPromise(executar(pedido, url, requisicao)),
            ),
          );
        }),
      );
    return {
      fetch: atender,
      diagnosticosTranscricaoInicial: instancia.diagnosticosTranscricaoInicial,
    };
  });

export const criarMock = (
  ...[
    arquivos,
    demonstracao,
    cookie,
    resolver,
    lerCredencial,
    origem,
    transporte,
    lerAcervo,
    ...contas
  ]: Parameters<typeof criarMockComUpload>
) =>
  Effect.map(
    criarMockComUpload(
      arquivos,
      demonstracao,
      cookie,
      resolver,
      lerCredencial,
      origem,
      transporte,
      lerAcervo,
      ...contas,
    ),
    ({ roteador }) => roteador,
  );

export type RoteadorMock = Effect.Success<ReturnType<typeof criarMock>>;
