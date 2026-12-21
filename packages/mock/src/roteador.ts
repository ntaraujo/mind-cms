import { ORPCError, createRouterClient, implement } from "@orpc/server";
import { Effect, Result } from "effect";
import { criarAcervoMock } from "./conteudo-dados";
import { criarLeiturasMockConteudo, criarMockConteudo } from "./conteudo";
import { criarRotasPublicacaoServicoMock } from "./conteudo-publicacao-servico";
import { criarRotasMidiaTutorServicoMock } from "./midia-tutor-servico";
import { apresentarAula } from "./apresentacao-conteudo";

import {
  aplicarMascaramento,
  contrato,
  errosBase,
  eventoEncerrado,
  eventoNoPacote,
  historicoIndividualDemonstracaoSchema,
  questionarioBemEstarSchema,
  projetarFontesRecomendacao,
  decidirRecomendacao,
  resolverAtribuicoesRecomendacao,
  sessaoNoPacote,
  type ContextoAutenticado,
  type ContextoInicialServico,
  type FalhaConsumoEventoMock,
  type AulaId,
  type ArquivoMidiaId,
  type ClienteContrato,
  type CursoId,
  type EventoAoVivoResumo,
  type EmpresaId,
  type InicioAdministrativo,
  type Jornada,
  type Origem,
  type PerfilAluno,
  type UsuarioId,
  type AgendaDemonstracao,
  type ParticipantesDemonstracao,
} from "@mind/contrato";

import { paginar } from "./paginacao";
import { criarDefinidores, type ResolvedorContextos } from "./contexto";
import {
  criarIdentidadeNavegador,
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
import { EstadoProgresso } from "./estado";
import { criarChavesApiMock } from "./identidade-chaves";
import { criarMockIntegracoes } from "./integracoes";
import { criarRotaMembrosDaEmpresaMock } from "./identidade-membros";
import { criarRotaVinculoMock } from "./identidade-vinculo";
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
import { criarCoordenacaoTitularMock, SaidaEventos } from "./saida";
import { criarRotasTutorMock } from "./tutor";
import { criarMockQualidadeTutor } from "./qualidade-tutor";
import { criarRotasConteudoPorFatoMock } from "./conteudo-fato-servico";
import { criarRotasProgressoPorFatoMock } from "./progresso-servico";
import { criarRotasConfiguracaoPorFatoMock } from "./configuracao-servico";
import { criarBuscaIndexadaTutorMock } from "./tutor-busca-indexada";
import { criarClientePublicacaoTutorMock } from "./tutor-cliente-publicacao";
import { criarComposicaoIndiceTutorMock } from "./tutor-indice-composicao";
import { criarRotasVisaoAluno } from "./visao-aluno";
import {
  consumirFatoColetivoRecomendacaoMock,
  criarConsumoRecomendacaoMock,
} from "./recomendacao-consumo";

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
    historico: ConstructorParameters<typeof EstadoProgresso>[6],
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

export const criarMockComUpload = async (
  arquivos: ArquivosConteudo,
  demonstracao: DemonstracaoMock,
  cookie: CookieSessao,
  resolverChaveApiDoHospedeiro: ResolvedorContextos["chaveApi"],
  lerCredencialChaveApi: () => string | null,
  origem: string,
  transporte: "navegador" | "http",
  lerAcervo: Parameters<typeof carregarLegendasIniciais>[0],
  ...contas: [] | [readonly UsuarioMock[]]
) => {
  const participantes = carregarParticipantesDemonstracaoMock(arquivos);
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
  const regrasPorEmpresa = carregarRegrasRecomendacao(arquivos);
  const regrasDaEmpresa = (empresaId: EmpresaId) => {
    const regras = regrasPorEmpresa.get(empresaId);
    if (regras === undefined)
      throw new Error("Regras de recomendação da empresa ausentes");
    return regras;
  };
  const caminhoQuestionario = "bem-estar/questionario.json";
  const questionarioBruto = arquivos.get(caminhoQuestionario);
  if (questionarioBruto === undefined) {
    throw new Error(
      `Questionário demonstrativo ausente: ${caminhoQuestionario}`,
    );
  }
  const questionario = questionarioBemEstarSchema.parse(
    JSON.parse(questionarioBruto),
  );
  const acervo = criarAcervoMock(
    arquivos,
    demonstracao.montarAulasAoVivo(agendaMetricas),
  );
  const { catalogo } = acervo;
  const historicoBruto = arquivos.get("demonstracao/historico-individual.json");
  if (historicoBruto === undefined)
    throw new Error("Histórico individual de demonstração ausente");
  const historicoIndividual = historicoIndividualDemonstracaoSchema.parse(
    JSON.parse(historicoBruto),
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
  const saida = new SaidaEventos(({ eventoId, tipo }) => {
    console.error("Falha de entrega na saída do mock", { eventoId, tipo });
  });
  const { gate, iniciarTitular, autenticarTitular, consumirTitular } =
    criarCoordenacaoTitularMock();
  const celulaExclusao = saida.criarCelulaExclusao(
    gate,
    criarProjecaoIdentidadeMock(contasIniciais),
    criarProjecaoPedidosPrivacidadeMock(),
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
  const estado = new EstadoProgresso(
    catalogo,
    empresas,
    contasIniciais.map(pessoaMock),
    saida,
    acervo.cursosPublicadosDaJornada,
    dadosMetricas,
    historicoIndividual,
    partida,
  );
  const perfisIniciais = new Map(
    contasIniciais.map((usuario): [UsuarioId, PerfilAluno | null] => [
      usuario.id,
      usuario.perfil,
    ]),
  );
  if (contas.length === 0) {
    for (const { usuarioId, perfil } of montarPerfisIniciaisDemonstracao(
      participantes,
    ))
      perfisIniciais.set(usuarioId, perfil);
  }
  const perfis = criarMockPerfilInicial(catalogo, perfisIniciais);
  saida.ouvir((evento) => {
    if (evento.tipo === "usuario.criado") {
      const pessoa = mockIdentidade.pessoa(evento.payload.usuarioId);
      if (pessoa === undefined || pessoa.empresaId !== evento.empresa) {
        throw new Error("Cadastro publicado sem uma pessoa da empresa");
      }
      estado.adicionarUsuario(pessoa);
    }
    if (evento.tipo === "privacidade.exclusao_solicitada") {
      estado.excluirUsuario(evento.payload.usuarioId);
      perfis.excluir(evento.payload.usuarioId);
    }
  });
  const resolver = mockIdentidade.resolver;
  const definidores = criarDefinidores(resolver);
  const { publica, autenticada } = definidores;
  const mockEmpresas = criarMockEmpresas(autenticada, empresas);
  const clienteEmpresas = createRouterClient(mockEmpresas, {
    context: { capacidadeServico: null },
  });
  const lerPacoteConteudo = async () =>
    (await clienteEmpresas.configuracao()).pacote;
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
    const verificarSessao = () => {
      if (sessaoAtual() === null) throw new ORPCError("UNAUTHORIZED");
    };
    const definidoresDaSessao = criarDefinidores({
      ...resolver,
      autenticado: sessaoAtual,
    });
    const clienteEmpresasDaSessao = createRouterClient(
      criarMockEmpresas(definidoresDaSessao.autenticada, empresas),
      { context: { capacidadeServico: null } },
    );
    const buscar = criarBuscaIndexadaTutorMock(indiceTutor, () => {
      const { conteudoVersoes } = criarMockConteudo(
        definidoresDaSessao.autenticada,
        acervo,
        async () => (await clienteEmpresasDaSessao.configuracao()).pacote,
        (empresa, em, fato) => saida.registrar(empresa, em, fato),
        (sessao) => lerPacoteDaEmpresa(sessao.empresaId),
      );
      return createRouterClient(conteudoVersoes, {
        context: { capacidadeServico: null },
      });
    });
    return {
      verificarSessao,
      buscar: async (signal: AbortSignal) => {
        const fontes = await buscar(contexto, signal, "todas");
        verificarSessao();
        return fontes;
      },
      buscarAulas: async (signal: AbortSignal) => {
        const fontes = await buscar(contexto, signal, "aulas");
        verificarSessao();
        return fontes;
      },
      retencaoMs: async (signal: AbortSignal) => {
        const { retencao } = await clienteEmpresasDaSessao.configuracao(
          undefined,
          { signal },
        );
        signal.throwIfAborted();
        verificarSessao();
        return retencao.conversasTutorDias * DIA_MS;
      },
    };
  };
  const mockConfiguracao = criarMockConfiguracao(definidores, saida, partida);
  const clienteConfiguracao = createRouterClient(mockConfiguracao.router, {
    context: { capacidadeServico: null },
  });
  const limiteVideoDaSessao = async () =>
    (await clienteConfiguracao.minhaConfiguracao({})).limiteConclusaoVideo;
  const privacidade = criarMockPrivacidade(
    resolver,
    (entrada): Promise<null> =>
      createRouterClient(identidade, {
        context: { capacidadeServico: null },
      }).removerTitular(entrada),
    saida,
    async (empresaId) =>
      (await clienteEmpresas.listar()).some(({ id }) => id === empresaId),
    (contexto, registrar) =>
      Effect.runPromise(
        Effect.scoped(
          iniciarTitular(contexto.usuarioId, contexto.empresaId).pipe(
            Effect.map(registrar),
          ),
        ),
      ),
    autenticarTitular,
    consumirTitular,
    celulaExclusao,
    reportarExclusao,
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
  const recomendacaoMock = criarConsumoRecomendacaoMock(
    saida,
    async (evento, signal, confirmar) => {
      signal.throwIfAborted();
      const capacidadeServico = {};
      let ativa = true;
      const revogar = () => {
        ativa = false;
      };
      signal.addEventListener("abort", revogar, { once: true });
      const autenticar: ResolvedorContextos["servico"] = (capacidade) =>
        ativa && capacidade === capacidadeServico
          ? { servico: "recomendacao", fato: evento }
          : null;
      const contexto = { capacidadeServico };
      const definidoresTentativa = criarDefinidores({
        ...resolver,
        servico: autenticar,
      });
      const criarAuditoria = (contextoServico: ContextoInicialServico) =>
        privacidade.criarClienteAuditoriaServico(autenticar, contextoServico);
      const vinculo = criarRotaVinculoMock(
        definidoresTentativa,
        (empresaId, usuarioId) =>
          mockIdentidade.alunosDaEmpresa(empresaId).includes(usuarioId),
        criarAuditoria,
      );
      const criarVinculo = (contextoServico: ContextoInicialServico) =>
        createRouterClient(vinculo, { context: contextoServico });
      const pacote = criarMockPacoteVigentePorFato(
        definidoresTentativa.comServico,
        empresas,
        criarVinculo,
        criarAuditoria,
      );
      const conteudo = createRouterClient(
        criarRotasConteudoPorFatoMock(
          definidoresTentativa,
          acervo,
          (context) => createRouterClient(pacote, { context }),
          autenticar,
        ),
        { context: contexto },
      );
      const configuracao = createRouterClient(
        criarRotasConfiguracaoPorFatoMock(
          definidoresTentativa.comServico,
          mockConfiguracao,
          autenticar,
          criarVinculo,
          criarAuditoria,
        ),
        { context: contexto },
      );
      const progresso = createRouterClient(
        criarRotasProgressoPorFatoMock(
          definidoresTentativa.comServico,
          estado,
          autenticar,
          criarVinculo,
        ),
        { context: contexto },
      );
      return Effect.runPromise(
        Effect.tryPromise({
          try: async () => {
            const lerMarcador = createRouterClient(
              privacidade.criarRotaMarcadorRecomendacao(autenticar),
              { context: contexto },
            );
            const marcador = await lerMarcador(undefined, { signal });
            if (marcador.situacao === "marcado") return;
            const catalogo = await conteudo.catalogo(undefined, { signal });
            const atribuicoes = await configuracao.atribuicoesRecomendacao(
              undefined,
              {
                signal,
              },
            );
            const matriculas = await progresso.matriculasRecomendacao(
              undefined,
              {
                signal,
              },
            );
            signal.throwIfAborted();
            const atual = autenticar(capacidadeServico);
            if (
              atual === null ||
              atual.servico !== "recomendacao" ||
              atual.fato !== evento
            )
              throw new Error("Capacidade de recomendação revogada");
            confirmar(
              projetarFontesRecomendacao(
                catalogo.jornadas,
                atribuicoes,
                matriculas,
              ),
            );
          },
          // A rejeição segue intacta para o consumo da recomendação.
          catch: (causa): unknown => causa,
        }).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              signal.removeEventListener("abort", revogar);
              revogar();
            }),
          ),
        ),
      );
    },
    (usuarioId) => {
      const perfil = perfis.ler(usuarioId);
      return perfil.estado === "respondido" ? perfil.perfil : null;
    },
    regrasDaEmpresa,
  );
  saida.ouvirAssincrono((evento, signal) => {
    switch (evento.tipo) {
      case "matricula.criada":
      case "aula.concluida":
      case "curso.concluido":
      case "trilha.concluida":
      case "sinal.recebido":
        return recomendacaoMock.consumir(evento, signal);
      case "evento.agendado":
      case "configuracao.alterada":
        return consumirFatoColetivoRecomendacaoMock(evento);
      default:
        return Effect.void;
    }
  });
  saida.ouvirAssincrono((evento, signal) => {
    if (evento.tipo !== "presenca.registrada") return Effect.void;
    const falhaPresenca = (causa: unknown): FalhaConsumoEventoMock => ({
      _tag: "FalhaPresencaProgressoMock",
      causa,
    });
    return Effect.try({
      try: () => {
        signal.throwIfAborted();
        const capacidadeServico = {};
        let ativa = true;
        const revogar = () => {
          ativa = false;
        };
        signal.addEventListener("abort", revogar, { once: true });
        const autenticar: ResolvedorContextos["servico"] = (capacidade) =>
          ativa && capacidade === capacidadeServico
            ? { servico: "progresso", fato: evento }
            : null;
        const contexto = { capacidadeServico };
        const definidoresTentativa = criarDefinidores({
          ...resolver,
          servico: autenticar,
        });
        const criarAuditoria = (contextoServico: ContextoInicialServico) =>
          privacidade.criarClienteAuditoriaServico(autenticar, contextoServico);
        const vinculo = criarRotaVinculoMock(
          definidoresTentativa,
          (empresaId, usuarioId) =>
            mockIdentidade.alunosDaEmpresa(empresaId).includes(usuarioId),
          criarAuditoria,
        );
        const criarVinculo = (contextoServico: ContextoInicialServico) =>
          createRouterClient(vinculo, { context: contextoServico });
        const pacote = criarMockPacoteVigentePorFato(
          definidoresTentativa.comServico,
          empresas,
          criarVinculo,
          criarAuditoria,
        );
        const conteudo = createRouterClient(
          criarRotasConteudoPorFatoMock(
            definidoresTentativa,
            acervo,
            (contextoServico) =>
              createRouterClient(pacote, { context: contextoServico }),
            autenticar,
          ),
          { context: contexto },
        );
        return { conteudo, revogar };
      },
      catch: falhaPresenca,
    }).pipe(
      Effect.flatMap(({ conteudo, revogar }) =>
        Effect.tryPromise({
          try: async () => {
            const publicacao = await conteudo.presenca(undefined, { signal });
            const aula = publicacao.curso.aulas.find(
              (item) => item.id === evento.payload.aulaId,
            );
            if (aula === undefined)
              throw new Error("Aula da presença fora do curso publicado");
            signal.throwIfAborted();
            estado.aplicarPresenca(evento);
          },
          catch: falhaPresenca,
        }).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              signal.removeEventListener("abort", revogar);
              revogar();
            }),
          ),
        ),
      ),
    );
  });
  const mockPrivacidade = privacidade.router;
  const empresaExiste = (empresaId: EmpresaId) =>
    clienteEmpresas.existe({ empresaId });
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
    const { autenticada: autenticadaDaSessao } = criarDefinidores({
      autenticado: () => contexto,
      chaveApi: () => null,
      servico: resolver.servico,
    });
    const empresasDaSessao = createRouterClient(
      criarMockEmpresas(autenticadaDaSessao, empresas),
      { context: { capacidadeServico: null } },
    );
    return createRouterClient(
      criarLeiturasMockConteudo(
        autenticadaDaSessao,
        acervo,
        async () => (await empresasDaSessao.configuracao()).pacote,
      ),
      { context: { capacidadeServico: null } },
    );
  };
  const cargaLegendas = await carregarLegendasIniciais(lerAcervo, catalogo);
  const midia = criarMidiaMock(
    definidores,
    async (contexto, arquivoId) =>
      (
        await conteudoDaSessao(contexto).autorizarMidia({
          arquivosIds: [arquivoId],
        })
      ).includes(arquivoId)
        ? "aprovada"
        : "negada",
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
    saida,
    acervo.publicacoesIniciais,
    cargaLegendas.legendas,
    (contexto, autenticar) =>
      criarClientePublicacaoTutorMock(
        acervo,
        resolver,
        autenticar,
        contexto,
        midia.lerArquivoTutor,
      ),
  );
  for (const falha of indiceTutor.diagnosticosTranscricaoInicial) {
    console.error("Falha de transcrição inicial do Tutor mock", falha);
  }
  const clienteMidia = createRouterClient(midia.rotas, {
    context: { capacidadeServico: null },
  });
  const lerMidia = async (
    contexto: ContextoAutenticado,
    arquivoId: ArquivoMidiaId,
  ) => {
    const { autenticada: autenticadaDaSessao } = criarDefinidores({
      autenticado: () => contexto,
      chaveApi: () => null,
      servico: resolver.servico,
    });
    const cliente = createRouterClient(
      midia.criarRotas(autenticadaDaSessao, async (ator, id) =>
        (
          await conteudoDaSessao(ator).autorizarMidia({ arquivosIds: [id] })
        ).includes(id)
          ? "aprovada"
          : "negada",
      ),
      { context: { capacidadeServico: null } },
    );
    return (
      await cliente.pedirUrlLeitura({ arquivoId, validadeSegundos: 7200 })
    ).urlLeitura;
  };
  const historiaEventos = historiaEventosAoVivo(partida, agendaMetricas);
  const mockEventosAoVivo = criarMockEventosAoVivo(
    definidores,
    lerPacoteDaEmpresa,
    saida,
    (empresaId, usuarioId) =>
      mockIdentidade.alunosDaEmpresa(empresaId).includes(usuarioId),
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
  const agendaFutura = async (agora: Date): Promise<AgendaFutura> => {
    const resumos = await clienteEventosAoVivo.agenda({});
    return Promise.all(
      resumos
        .filter((resumo) => !eventoEncerrado(resumo, agora.getTime()))
        .map((resumo) => clienteEventosAoVivo.detalhe({ eventoId: resumo.id })),
    );
  };
  const agendaFuturaDoAluno = async (
    empresaId: EmpresaId,
    agora: Date,
  ): Promise<AgendaFutura> => {
    const pacote = lerPacoteDaEmpresa(empresaId);
    if (pacote === undefined) {
      throw new ORPCError("NAO_ENCONTRADO", {
        ...errosBase.NAO_ENCONTRADO,
        defined: true,
      });
    }
    // As rotas de Eventos usam o mesmo ator. A projeção não reutiliza
    // a visibilidade ampliada da plataforma nem troca os papéis do cookie.
    const agenda = await agendaFutura(agora);
    return agenda.flatMap((evento) =>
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
  };

  const semSessoes = ({
    sessoes: _sessoes,
    ...resumo
  }: AgendaFutura[number]): EventoAoVivoResumo => resumo;

  const usuarioDe = (empresaId: EmpresaId, usuarioId: UsuarioId): PessoaMock =>
    estado.aluno(empresaId, usuarioId).usuario;

  const jornadaDe = (curso: CursoCatalogo): Jornada => {
    const jornada = catalogo.jornadas.find(
      (item) => item.id === curso.base.jornadaId,
    );
    if (jornada === undefined) {
      throw new Error(`Curso ${curso.base.id} aponta para jornada inexistente`);
    }
    return jornada;
  };

  const cursosVisiveis = (usuario: PessoaMock) =>
    estado.cursosDaEmpresa(usuario.empresaId);

  const cursoVisivel = (
    usuario: PessoaMock,
    cursoId: CursoId,
  ): CursoCatalogo | undefined =>
    cursosVisiveis(usuario).find((curso) => curso.base.id === cursoId);

  const aulaVisivel = (
    usuario: PessoaMock,
    aulaId: AulaId,
  ): AulaCatalogo | undefined => {
    const aula = catalogo.aulas.get(aulaId);
    if (aula === undefined) return undefined;
    return cursoVisivel(usuario, aula.cursoId) === undefined ? undefined : aula;
  };

  const decisaoAtual = (usuario: PessoaMock, agora: Date) => {
    const visiveis = cursosVisiveis(usuario);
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
    const fontes = projetarFontesRecomendacao(
      jornadas,
      atribuicoes,
      estado.paraRecomendacao(usuario.empresaId, usuario.id).matriculas,
    );
    const perfil = perfis.ler(usuario.id);
    return decidirRecomendacao({
      ...fontes,
      perfil: perfil.estado === "respondido" ? perfil.perfil : null,
      regras: regrasDaEmpresa(usuario.empresaId),
      sinais: recomendacaoMock.sinais(usuario.empresaId, usuario.id),
      agora: agora.toISOString(),
    });
  };
  const inicio = (usuario: PessoaMock, agenda: AgendaFutura, agora: Date) => {
    const visiveis = cursosVisiveis(usuario);
    const registros = estado.registros(usuario.empresaId, usuario.id);
    const decisao = decisaoAtual(usuario, agora);

    const matriculas = estado.aluno(usuario.empresaId, usuario.id).matriculas;
    const cursosParaContinuar = visiveis.filter((curso) => {
      const matricula = matriculas.get(curso.base.id);
      return matricula === undefined || matricula.concluidaEm === null;
    });
    const [continuarCandidato] = cursosParaContinuar
      .flatMap((curso) => {
        const progresso = estado.resumoCurso(
          usuario.empresaId,
          usuario.id,
          curso,
        );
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
        return progresso.ultimaAtividadeEm === null || proxima === undefined
          ? []
          : [
              {
                aula: proxima,
                quando: Date.parse(progresso.ultimaAtividadeEm),
              },
            ];
      })
      .sort((a, b) => b.quando - a.quando);
    const continuarAula =
      continuarCandidato === undefined ? undefined : continuarCandidato.aula;

    const [proximo] = agenda;
    const encontro = proximo === undefined ? undefined : semSessoes(proximo);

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
        encontro === undefined
          ? null
          : {
              evento: encontro,
              origem: {
                camada: "empresa",
                definidaPor: estado.nomeDaEmpresa(usuario.empresaId),
                textoVisivel: null,
              },
            },
      recomendados: decisao.recomendados.slice(0, MAXIMO_RECOMENDADOS),
    } satisfies InicioAdministrativo;
  };

  const ordemCatalogo = (usuario: PessoaMock, agora: Date) =>
    decisaoAtual(usuario, agora).catalogo;

  const projetarInicioAdministrativo = async (
    usuario: PessoaMock,
    agora: Date,
  ) =>
    inicio(usuario, await agendaFuturaDoAluno(usuario.empresaId, agora), agora);
  const projetarInicio = async (usuario: PessoaMock, agora: Date) => {
    const base = await projetarInicioAdministrativo(usuario, agora);
    const progresso = estado.paraRecomendacao(usuario.empresaId, usuario.id);
    const registros = new Map(
      progresso.aulas.map((aula) => [aula.aulaId, aula]),
    );
    const reflexoes = new Set(progresso.aulasComReflexao);
    const lembrete = cursosVisiveis(usuario)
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
  };
  const projetarOrdem = async (usuario: PessoaMock, agora: Date) =>
    ordemCatalogo(usuario, agora);

  const pacoteVigentePorFato = criarMockPacoteVigentePorFato(
    definidores.comServico,
    empresas,
    (contexto) =>
      createRouterClient(identidade.vinculoPorFato, { context: contexto }),
    (contexto) =>
      privacidade.criarClienteAuditoriaServico(resolver.servico, contexto),
  );
  const conteudoPublicacaoServico = criarRotasPublicacaoServicoMock(
    definidores,
    acervo,
  );
  const roteador = {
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
    ),
    qualidadeTutor: criarMockQualidadeTutor(definidores),
    tutor: criarRotasTutorMock(definidores, {
      historico: saida.criarHistoricoTutor(),
      ouvir: (consumir) => saida.ouvir(consumir),
      situacaoIndexacaoAula: indiceTutor.situacaoIndexacaoAula,
      mascarar: async (_contexto, texto) => {
        const { saida: mascara } = aplicarMascaramento(texto);
        return {
          texto: mascara.texto,
          houveMascara: mascara.tiposMascarados.length > 0,
        };
      },
      prepararContexto: prepararContextoTutor,
      publicar: (empresa, ocorridoEm, payload, celula, historico) =>
        saida.registrarRespostaTutor(
          empresa,
          ocorridoEm,
          payload,
          celula,
          historico,
        ),
    }),
    integracoes: criarMockIntegracoes(definidores, saida),
    bemEstar: criarMockBemEstar(definidores, {
      questionario,
      lerBemEstarLigado: mockConfiguracao.lerBemEstarLigado,
      saida,
      autenticarTitular,
      consumirTitular,
      executarCheckin: (contexto, consentimentoId, confirmar) =>
        Effect.runPromise(
          Effect.scoped(
            Effect.gen(function* () {
              const capacidade = yield* iniciarTitular(
                contexto.usuarioId,
                contexto.empresaId,
              );
              const verificar = createRouterClient(consentimentoCheckin, {
                context: { capacidadeTransacao: capacidade },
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
        ),
    }),
    notificacoes: criarMockNotificacoes(
      definidores,
      {
        saida,
        alunosDaEmpresa: mockIdentidade.alunosDaEmpresa,
        lembreteDaAula: (aulaId) => {
          const aula = catalogo.aulas.get(aulaId);
          if (aula === undefined)
            throw new Error(`Aula concluída fora do catálogo: ${aulaId}`);
          const acao = acaoDoAplique(aula);
          return acao === null ? null : { titulo: aula.resumo.titulo, acao };
        },
        eventosAoVivo: clienteEventosAoVivo,
      },
      historiaEventos,
    ),
    midia: midia.rotas,
    metricas: {
      dashboard: autenticada(contrato.metricas.dashboard).handler(
        ({ input, context, errors }) => {
          const empresaId = empresaDoDashboard(context, input.empresaId);
          if (empresaId === null) {
            throw errors.SEM_PERMISSAO();
          }
          return calcularDashboardMock(
            empresaId,
            input,
            context.papeis.includes("plataforma"),
            dadosMetricas,
          );
        },
      ),
    },
    conteudo: {
      ...criarLeiturasMockConteudo(autenticada, acervo, lerPacoteConteudo),
      aula: autenticada(contrato.conteudo.aula).handler(
        async ({ input, context, errors }) => {
          const usuario = usuarioDe(context.empresaId, context.usuarioId);
          const aula = aulaVisivel(usuario, input.aulaId);
          if (aula === undefined) throw errors.NAO_ENCONTRADO();
          const curso = cursoVisivel(usuario, aula.cursoId);
          if (curso === undefined) throw errors.NAO_ENCONTRADO();
          const anterior = curso.aulas[aula.posicaoNoCurso - 1];
          const proxima = curso.aulas[aula.posicaoNoCurso + 1];
          return {
            aula: await Effect.runPromise(
              apresentarAula(aula.publicada, (id) =>
                Effect.tryPromise({
                  try: () => lerMidia(context, id),
                  catch: (causa) => causa,
                }),
              ),
            ),
            curso: {
              id: curso.base.id,
              titulo: curso.base.titulo,
              jornada: jornadaDe(curso),
            },
            modulo: {
              id: aula.moduloId,
              titulo: aula.moduloTitulo,
              posicao: aula.moduloPosicao,
            },
            anterior: anterior === undefined ? null : anterior.resumo,
            proxima: proxima === undefined ? null : proxima.resumo,
          };
        },
      ),
    },
    progresso: {
      doAluno: criarRotaProgressoDoAluno(autenticada, estado, saida),
      paraRecomendacao: autenticada(
        contrato.progresso.paraRecomendacao,
      ).handler(({ context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return estado.paraRecomendacao(context.empresaId, context.usuarioId);
      }),
      matricular: autenticada(contrato.progresso.matricular).handler(
        async ({ input, context, errors }) => {
          const usuario = usuarioDe(context.empresaId, context.usuarioId);
          const curso = cursoVisivel(usuario, input.cursoId);
          if (curso === undefined) throw errors.NAO_ENCONTRADO();
          const limiteVideo = await limiteVideoDaSessao();
          estado.matricular(context.empresaId, usuario.id, curso, new Date());
          return estado.progressoCurso(
            context.empresaId,
            usuario.id,
            curso,
            limiteVideo,
          );
        },
      ),
      meu: autenticada(contrato.progresso.meu).handler(async ({ context }) => {
        const usuario = usuarioDe(context.empresaId, context.usuarioId);
        const agora = new Date();
        const limiteVideo = await limiteVideoDaSessao();
        const cursos = cursosVisiveis(usuario)
          .map((curso) =>
            estado.progressoCurso(
              context.empresaId,
              usuario.id,
              curso,
              limiteVideo,
            ),
          )
          .filter((progresso) => progresso.matricula !== null);
        const registros = estado.registros(context.empresaId, usuario.id);
        const minutosEstudados = [...registros.entries()].reduce(
          (total, [aulaId, registro]) => {
            const aula = catalogo.aulas.get(aulaId);
            return registro.situacao === "concluida" && aula !== undefined
              ? total + aula.resumo.duracaoMinutos
              : total;
          },
          0,
        );
        const aluno = estado.aluno(context.empresaId, usuario.id);
        return {
          totais: {
            aulasConcluidas: [...registros.values()].filter(
              (registro) => registro.situacao === "concluida",
            ).length,
            cursosConcluidos: cursos.filter((progresso) => {
              const matricula = aluno.matriculas.get(progresso.cursoId);
              return matricula !== undefined && matricula.concluidaEm !== null;
            }).length,
            minutosEstudados,
          },
          metaSemanal: estado.metaSemanal(context.empresaId, usuario.id, agora),
          cursos,
          certificados: [...aluno.certificados].reverse(),
        };
      }),
      minhasReflexoes: autenticada(contrato.progresso.minhasReflexoes).handler(
        ({ input: { aulaId, ...pagina }, context }) =>
          paginar(
            estado
              .aluno(context.empresaId, context.usuarioId)
              .reflexoes.filter(
                (reflexao) => aulaId === null || reflexao.aulaId === aulaId,
              ),
            (reflexao) => ({ instante: reflexao.enviadaEm, id: reflexao.id }),
            pagina,
          ),
      ),
      doCurso: autenticada(contrato.progresso.doCurso).handler(
        async ({ input, context, errors }) => {
          const usuario = usuarioDe(context.empresaId, context.usuarioId);
          const curso = cursoVisivel(usuario, input.cursoId);
          if (curso === undefined) throw errors.NAO_ENCONTRADO();
          const limiteVideo = await limiteVideoDaSessao();
          return estado.progressoCurso(
            context.empresaId,
            usuario.id,
            curso,
            limiteVideo,
          );
        },
      ),
      daAula: autenticada(contrato.progresso.daAula).handler(
        async ({ input, context, errors }) => {
          if (
            input.titular.usuarioId !== context.usuarioId ||
            input.titular.empresaId !== context.empresaId
          )
            throw errors.SEM_PERMISSAO();
          const aula = aulaVisivel(
            usuarioDe(context.empresaId, context.usuarioId),
            input.aulaId,
          );
          if (aula === undefined) throw errors.NAO_ENCONTRADO();
          if (aula.publicada.tipo !== "video") {
            return estado.progressoAulaSemVideo(
              context.empresaId,
              context.usuarioId,
              aula.resumo.id,
              aula.publicada.tipo,
            );
          }
          const limiteVideo = await limiteVideoDaSessao();
          return estado.progressoAula(
            context.empresaId,
            context.usuarioId,
            aula,
            limiteVideo,
          );
        },
      ),
      concluirAulaTexto: autenticada(
        contrato.progresso.concluirAulaTexto,
      ).handler(({ input, context, errors }) => {
        const aula = aulaVisivel(
          usuarioDe(context.empresaId, context.usuarioId),
          input.aulaId,
        );
        if (aula === undefined) throw errors.NAO_ENCONTRADO();
        if (aula.publicada.tipo !== "texto") {
          throw errors.CONFLITO({
            message: "Só aulas de texto são concluídas diretamente",
          });
        }
        const certificadosEmitidos = estado.concluirTexto(
          context.empresaId,
          context.usuarioId,
          aula,
          new Date(),
        );
        return {
          progresso: estado.progressoAulaSemVideo(
            context.empresaId,
            context.usuarioId,
            aula.resumo.id,
            "texto",
          ),
          certificadosEmitidos,
        };
      }),
      registrarAvancoVideo: autenticada(
        contrato.progresso.registrarAvancoVideo,
      ).handler(async ({ input, context, errors }) => {
        if (
          input.titular.usuarioId !== context.usuarioId ||
          input.titular.empresaId !== context.empresaId
        )
          throw errors.SEM_PERMISSAO();
        const aula = aulaVisivel(
          usuarioDe(context.empresaId, context.usuarioId),
          input.aulaId,
        );
        if (aula === undefined) throw errors.NAO_ENCONTRADO();
        if (aula.publicada.tipo !== "video") {
          throw errors.CONFLITO({
            message: "Só aulas de vídeo têm avanço de reprodução",
          });
        }
        const limiteVideo = await limiteVideoDaSessao();
        const certificadosEmitidos = estado.registrarVideo(
          context.empresaId,
          context.usuarioId,
          aula,
          input.posicaoSegundos,
          input.trechos,
          new Date(),
          limiteVideo,
        );
        return {
          progresso: estado.progressoAula(
            context.empresaId,
            context.usuarioId,
            aula,
            limiteVideo,
          ),
          certificadosEmitidos,
        };
      }),
      enviarReflexao: autenticada(contrato.progresso.enviarReflexao).handler(
        ({ input, context, errors }) => {
          const aula = aulaVisivel(
            usuarioDe(context.empresaId, context.usuarioId),
            input.aulaId,
          );
          if (aula === undefined) throw errors.NAO_ENCONTRADO();
          return estado.enviarReflexao(
            context.empresaId,
            context.usuarioId,
            aula,
            input.texto,
            new Date(),
          );
        },
      ),
      definirMetaSemanal: autenticada(
        contrato.progresso.definirMetaSemanal,
      ).handler(({ input, context }) => {
        estado.definirMeta(
          context.empresaId,
          context.usuarioId,
          input.aulasPorSemana,
        );
        return estado.metaSemanal(
          context.empresaId,
          context.usuarioId,
          new Date(),
        );
      }),
      selo: publica(contrato.progresso.selo).handler(({ input, errors }) => {
        const selo = estado.selo(input.codigoSelo);
        if (selo === undefined) throw errors.NAO_ENCONTRADO();
        return selo;
      }),
    },
    recomendacao: {
      ...criarRotasVisaoAluno(autenticada, {
        aluno: (empresaId, usuarioId) =>
          mockIdentidade.alunoAtivo(empresaId, usuarioId)
            ? usuarioDe(empresaId, usuarioId)
            : undefined,
        inicio: projetarInicioAdministrativo,
        ordemCatalogo: projetarOrdem,
        saida,
      }),
      inicio: autenticada(contrato.recomendacao.inicio).handler(
        ({ context, errors }) => {
          if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
          return projetarInicio(
            usuarioDe(context.empresaId, context.usuarioId),
            new Date(),
          );
        },
      ),
      ordemCatalogo: autenticada(contrato.recomendacao.ordemCatalogo).handler(
        ({ context }) =>
          projetarOrdem(
            usuarioDe(context.empresaId, context.usuarioId),
            new Date(),
          ),
      ),
      perfilInicial: autenticada(contrato.recomendacao.perfilInicial).handler(
        ({ context }) => perfis.ler(context.usuarioId),
      ),
      responderPerfilInicial: autenticada(
        contrato.recomendacao.responderPerfilInicial,
      ).handler(({ context, input }) => {
        const usuario = usuarioDe(context.empresaId, context.usuarioId);
        return perfis.responder(
          usuario.id,
          input,
          cursosVisiveis(usuario),
          regrasDaEmpresa(usuario.empresaId),
        );
      }),
    },
  };
  return {
    roteador: implement(contrato)
      .$context<ContextoInicialServico>()
      .router(roteador),
    receberUpload: midia.receberUpload,
    receberLeitura: midia.receberLeitura,
    diagnosticosTranscricaoInicial: indiceTutor.diagnosticosTranscricaoInicial,
    criarRotaVinculoServico: (autenticar: ResolvedorContextos["servico"]) =>
      mockIdentidade.criarRotaVinculoServico(autenticar, (contexto) =>
        privacidade.criarClienteAuditoriaServico(autenticar, contexto),
      ),
    criarClienteAuditoriaServico: privacidade.criarClienteAuditoriaServico,
  };
};

export const criarMockHttp = async (
  arquivos: ArquivosConteudo,
  demonstracao: DemonstracaoMock,
  origem: string,
  lerAcervo: Parameters<typeof carregarLegendasIniciais>[0],
  ...contas: [] | [readonly UsuarioMock[]]
) => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  const requisicoes = new AsyncLocalStorage<{
    token: string | null;
    chave: string | null;
    cookie: string | null;
  }>();
  const atual = () => {
    const contexto = requisicoes.getStore();
    if (contexto === undefined)
      throw new Error("Requisição do mock HTTP ausente");
    return contexto;
  };
  const origemPublica = new URL(origem);
  const nome = "mind_mock_sessao";
  const atributos = `Path=/; HttpOnly; SameSite=Strict${origemPublica.protocol === "https:" ? "; Secure" : ""}`;
  const instancia = await criarMockComUpload(
    arquivos,
    demonstracao,
    {
      ler: () => atual().token,
      gravar: (token) => {
        const contexto = atual();
        contexto.token = token;
        contexto.cookie =
          token === null
            ? `${nome}=; Max-Age=0; ${atributos}`
            : `${nome}=${encodeURIComponent(token)}; ${atributos}`;
      },
    },
    () => null,
    () => atual().chave,
    origem,
    "http",
    lerAcervo,
    ...contas,
  );
  const { RPCHandler } = await import("@orpc/server/fetch");
  const rpc = new RPCHandler(instancia.roteador);
  const executar = async (pedido: Request, url: URL) => {
    if (url.pathname.startsWith("/midia/mock/upload/"))
      return instancia.receberUpload(pedido);
    const resultado = await rpc.handle(pedido, {
      prefix: "/rpc",
      context: { capacidadeServico: null },
    });
    if (!resultado.matched) return new Response(null, { status: 404 });
    const headers = new Headers(resultado.response.headers);
    headers.set("cache-control", "no-store");
    const cookie = atual().cookie;
    if (cookie !== null) headers.append("set-cookie", cookie);
    return new Response(resultado.response.body, {
      status: resultado.response.status,
      headers,
    });
  };
  const atender = async (pedido: Request) => {
    const url = new URL(pedido.url);
    if (url.origin !== origemPublica.origin)
      return new Response(null, { status: 404 });
    if (url.pathname === "/midia/mock") return instancia.receberLeitura(pedido);
    const campo = pedido.headers
      .get("cookie")
      ?.split(";")
      .map((item) => item.trim())
      .find((item) => item.startsWith(`${nome}=`));
    let token: string | null = null;
    if (campo !== undefined) {
      const decodificacao = Effect.runSync(
        Effect.result(
          Effect.try({
            try: () => decodeURIComponent(campo.slice(nome.length + 1)),
            catch: (causa): unknown => causa,
          }),
        ),
      );
      if (Result.isFailure(decodificacao)) {
        if (decodificacao.failure instanceof URIError)
          return new Response(null, { status: 400 });
        throw decodificacao.failure;
      }
      token = decodificacao.success;
    }
    return requisicoes.run(
      { token, chave: pedido.headers.get("x-api-key"), cookie: null },
      () => executar(pedido, url),
    );
  };
  return {
    fetch: atender,
    diagnosticosTranscricaoInicial: instancia.diagnosticosTranscricaoInicial,
  };
};

export const criarMock = async (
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
  (
    await criarMockComUpload(
      arquivos,
      demonstracao,
      cookie,
      resolver,
      lerCredencial,
      origem,
      transporte,
      lerAcervo,
      ...contas,
    )
  ).roteador;

export type RoteadorMock = Awaited<ReturnType<typeof criarMock>>;
