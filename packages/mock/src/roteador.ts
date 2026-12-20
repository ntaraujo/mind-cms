import { ORPCError, createRouterClient } from "@orpc/server";
import { criarAcervoMock } from "./conteudo-dados";
import { criarMockConteudo } from "./conteudo";

import {
  aplicarMascaramento,
  contrato,
  errosBase,
  eventoEncerrado,
  encontrosDosCursos,
  eventoNoPacote,
  sessaoNoPacote,
  type ContextoAutenticado,
  type RemoverTitularCliente,
  type AulaId,
  atribuicoesParaRecomendacao,
  type MinhaConfiguracao,
  type ClienteContrato,
  type CursoId,
  type CursoResumo,
  type EventoAoVivoResumo,
  type EmpresaId,
  type InicioAluno,
  type Jornada,
  type JornadaComCursos,
  type Origem,
  type PerfilAluno,
  type SessaoAtual,
  type UsuarioId,
} from "@mind/contrato";

import { criarDefinidores, type ResolvedorContextos } from "./contexto";
import {
  acaoDoAplique,
  type ArquivosConteudo,
  type AulaCatalogo,
  type CursoCatalogo,
} from "./dados/catalogo";
import { usuariosMock, type UsuarioMock } from "./dados/contas";
import { criarMockEmpresas, empresasIniciais } from "./empresas";
import { EstadoProgresso } from "./estado";
import { criarChavesApiMock } from "./identidade-chaves";
import { criarMockIntegracoes } from "./integracoes";
import { criarRotaMembrosDaEmpresaMock } from "./identidade-membros";
import { criarRotaProgressoDoAluno } from "./progresso-admin";
import { calcularDashboardMock } from "./metricas";
import { criarMidiaMock } from "./midia";
import { criarMockConfiguracao } from "./configuracao";
import { criarMockBemEstar } from "./bem-estar";
import { criarMockEventosAoVivo } from "./eventos-ao-vivo";
import { criarMockNotificacoes } from "./notificacoes";
import { criarMockPrivacidade } from "./privacidade";
import { criarMockPerfilInicial } from "./perfil-inicial";
import { criarMockRecomendacao } from "./recomendacao";
import { SaidaEventos } from "./saida";
import { criarRotasTutorMock } from "./tutor";
import { criarRotasVisaoAluno } from "./visao-aluno";
import {
  fontesDasAulasTutorMock,
  fontesDosDocumentosTutorMock,
} from "./tutor-fontes";

/** A remoção de titular é da Identidade (#6), que ainda não está neste mock. */
const removerTitularNaoIntegrado: RemoverTitularCliente = () =>
  Promise.reject(
    new Error(
      "O contrato de remoção de Identidade ainda não está integrado neste mock",
    ),
  );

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

/**
 * O que um cookie de sessão faz num servidor: guardar e devolver o token.
 * No navegador o mock guarda em memória; como servidor HTTP, num cookie real.
 */
export interface CookieSessao {
  ler(): string | null;
  gravar(token: string | null): void;
}

const DIA_MS = 24 * 60 * 60 * 1000;
const JANELA_LEMBRETE_DIAS = 10;
const MAXIMO_RECOMENDADOS = 3;

/** SHA-256 de `email:senha` em hexadecimal, o mesmo formato de `senhaHash`. */
const resumoDaSenha = async (email: string, senha: string): Promise<string> => {
  const bytes = new TextEncoder().encode(`${email}:${senha}`);
  const resumo = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(resumo, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
};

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
export const criarMockComUpload = (
  arquivos: ArquivosConteudo,
  cookie: CookieSessao,
  resolverChaveApiDoHospedeiro: ResolvedorContextos["chaveApi"],
  lerCredencialChaveApi: () => string | null,
) => {
  const acervo = criarAcervoMock(arquivos);
  const { catalogo } = acervo;
  const empresas = new Map(
    empresasIniciais.map((empresa) => [empresa.id, empresa]),
  );
  const lerPacoteDaEmpresa = (empresaId: EmpresaId) =>
    empresas.get(empresaId)?.pacote;
  const saida = new SaidaEventos(({ eventoId, tipo }) => {
    console.error("Falha de entrega na saída do mock", { eventoId, tipo });
  });
  const recomendacao = criarMockRecomendacao(saida);
  const partida = new Date();
  const estado = new EstadoProgresso(catalogo, empresas, usuariosMock, saida);
  const perfis = criarMockPerfilInicial(
    catalogo,
    usuariosMock.map((usuario): [UsuarioId, PerfilAluno | null] => [
      usuario.id,
      usuario.perfil,
    ]),
  );
  const sessoes = new Map<string, UsuarioId>();
  const chavesApi = criarChavesApiMock(saida);

  /** A borda: a sessão do cookie vira o contexto autenticado da rota. */
  const resolver: ResolvedorContextos = {
    autenticado: () => {
      const token = cookie.ler();
      const usuarioId = token === null ? undefined : sessoes.get(token);
      if (usuarioId === undefined) return null;
      const { usuario } = estado.aluno(usuarioId);
      return {
        usuarioId: usuario.id,
        empresaId: usuario.empresaId,
        papeis: usuario.papeis,
      };
    },
    chaveApi: () => {
      const credencial = lerCredencialChaveApi();
      // Uma credencial informada é julgada por Identidade, sem outra via se falhar.
      return credencial === null
        ? resolverChaveApiDoHospedeiro()
        : chavesApi.resolverChaveApi(credencial);
    },
  };
  const definidores = criarDefinidores(resolver);
  const midia = criarMidiaMock(
    definidores,
    () => "indisponivel",
    resolver.autenticado,
    cookie.ler,
    saida,
  );
  const { publica, autenticada } = definidores;
  // Cada módulo fala com os outros pela rota pública do contrato, com o
  // mesmo cookie da chamada que está em andamento, ou pelos eventos.
  const mockEmpresas = criarMockEmpresas(autenticada, empresas);
  const clienteEmpresas: ClienteContrato["empresas"] =
    createRouterClient(mockEmpresas);
  const mockConteudo = criarMockConteudo(
    autenticada,
    acervo,
    async () => (await clienteEmpresas.configuracao()).pacote,
    (empresa, em, fato) => saida.registrar(empresa, em, fato),
  );
  const mockConfiguracao = criarMockConfiguracao(definidores, saida, partida);
  const mockPrivacidade = criarMockPrivacidade(
    resolver,
    removerTitularNaoIntegrado,
    saida,
    async (empresaId) =>
      (await clienteEmpresas.listar()).some(({ id }) => id === empresaId),
  );
  const mockEventosAoVivo = criarMockEventosAoVivo(
    definidores,
    lerPacoteDaEmpresa,
    (empresa, quando, evento) => saida.registrar(empresa, quando, evento),
    (empresaId, usuarioId) =>
      usuariosMock.some(
        (usuario) =>
          usuario.empresaId === empresaId &&
          usuario.id === usuarioId &&
          usuario.papeis.includes("aluno"),
      ),
    async (id) =>
      (await clienteEmpresas.listar()).some((empresa) => empresa.id === id),
  );
  const clienteEventosAoVivo: ClienteContrato["eventosAoVivo"] =
    createRouterClient(mockEventosAoVivo);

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

  const usuarioDe = (usuarioId: UsuarioId): UsuarioMock =>
    estado.aluno(usuarioId).usuario;

  const sessaoDe = (usuario: UsuarioMock): SessaoAtual => ({
    usuarioId: usuario.id,
    empresaId: usuario.empresaId,
    papeis: usuario.papeis,
  });

  const jornadaDe = (curso: CursoCatalogo): Jornada => {
    const jornada = catalogo.jornadas.find(
      (item) => item.id === curso.base.jornadaId,
    );
    if (jornada === undefined) {
      throw new Error(`Curso ${curso.base.id} aponta para jornada inexistente`);
    }
    return jornada;
  };

  const cursosVisiveis = (usuario: UsuarioMock) =>
    estado.cursosDaEmpresa(usuario.empresaId);

  const cursoVisivel = (
    usuario: UsuarioMock,
    cursoId: CursoId,
  ): CursoCatalogo | undefined =>
    cursosVisiveis(usuario).find((curso) => curso.base.id === cursoId);

  const aulaVisivel = (
    usuario: UsuarioMock,
    aulaId: AulaId,
  ): AulaCatalogo | undefined => {
    const aula = catalogo.aulas.get(aulaId);
    if (aula === undefined) return undefined;
    return cursoVisivel(usuario, aula.cursoId) === undefined ? undefined : aula;
  };

  /** O próximo encontro com sessão ligada ao curso. */
  const encontroDoCurso = (agenda: AgendaFutura, curso: CursoCatalogo) => {
    const encontro = encontrosDosCursos(agenda, Date.now()).get(curso.base.id);
    return encontro === undefined ? null : encontro;
  };

  const resumoDe = (
    curso: CursoCatalogo,
    agenda: AgendaFutura,
  ): CursoResumo => {
    const { descricao: _d, objetivos: _o, modulos: _m, ...resumo } = curso.base;
    return { ...resumo, encontro: encontroDoCurso(agenda, curso) };
  };

  const agruparPorJornada = (
    usuario: UsuarioMock,
    agenda: AgendaFutura,
  ): JornadaComCursos[] =>
    catalogo.jornadas.flatMap((jornada) => {
      const cursos = cursosVisiveis(usuario)
        .filter((curso) => curso.base.jornadaId === jornada.id)
        .map((curso) => resumoDe(curso, agenda));
      // Jornada fora do pacote da empresa não aparece nem pode ser aberta.
      return cursos.length === 0 ? [] : [{ jornada, cursos }];
    });

  const clienteConfiguracao: ClienteContrato["configuracao"] =
    createRouterClient(mockConfiguracao.router);
  type ConfiguracaoDaProjecao = Pick<MinhaConfiguracao, "obrigatorios" | "prioridades">;
  const configuracaoDaVisao = async (usuario: UsuarioMock): Promise<ConfiguracaoDaProjecao> => {
    // A visão autorizada preserva o ator de gestão; nunca fabrica uma sessão de aluno.
    const contexto = { empresaId: usuario.empresaId, alunoId: usuario.id, recorte: null };
    const [obrigatorios, prioridades] = await Promise.all([
      clienteConfiguracao.cadeia({ chave: "trilhaObrigatoria", contexto }),
      clienteConfiguracao.cadeia({ chave: "prioridadeTrilha", contexto }),
    ]);
    return {
      obrigatorios: obrigatorios.flatMap(({ vencedora: { dado, textoVisivel } }) =>
        dado.chave === "trilhaObrigatoria" ? [{ ...dado.valor, textoVisivel }] : [],
      ),
      prioridades: prioridades.flatMap(({ vencedora: { dado, textoVisivel } }) =>
        dado.chave === "prioridadeTrilha" ? [{ ...dado.valor, textoVisivel }] : [],
      ),
    };
  };

  const decidir = (usuario: UsuarioMock, agora: Date, configuracao: ConfiguracaoDaProjecao) => {
    const visiveis = cursosVisiveis(usuario);
    const jornadas = catalogo.jornadas.map((jornada) => ({
      jornada,
      cursos: visiveis
        .filter(({ base }) => base.jornadaId === jornada.id)
        .map(({ base }) => base),
    }));
    const atribuicoes = atribuicoesParaRecomendacao(configuracao, visiveis.map(({ base }) => base));
    const perfil = perfis.ler(usuario.id);
    return recomendacao.decidir({
      empresaId: usuario.empresaId,
      usuarioId: usuario.id,
      jornadas,
      atribuicoes,
      perfil: perfil.estado === "pendente" ? null : perfil.perfil,
      progresso: visiveis.map((curso) =>
        estado.progressoCurso(usuario.id, curso),
      ),
      agora,
    });
  };

  const inicio = (
    usuario: UsuarioMock,
    agora: Date,
    agenda: AgendaFutura,
    configuracao: ConfiguracaoDaProjecao,
  ): InicioAluno => {
    const visiveis = cursosVisiveis(usuario);
    const registros = estado.registros(usuario.id);

    const decisao = decidir(usuario, agora, configuracao);

    const aulasVisiveis = visiveis.flatMap((curso) => curso.aulas);
    const emAndamento = aulasVisiveis
      .flatMap((aula) => {
        const registro = registros.get(aula.resumo.id);
        return registro !== undefined && registro.situacao === "em_andamento"
          ? [{ aula, quando: registro.atualizadaEm.getTime() }]
          : [];
      })
      .sort((a, b) => b.quando - a.quando);
    const proximaDoCursoRecente = visiveis
      .flatMap((curso) => {
        const progresso = estado.progressoCurso(usuario.id, curso);
        const proxima = curso.aulas.find(
          (aula) => registros.get(aula.resumo.id)?.situacao !== "concluida",
        );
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
    const [continuarCandidato] = [...emAndamento, ...proximaDoCursoRecente];
    const continuarAula =
      continuarCandidato === undefined ? undefined : continuarCandidato.aula;

    const reflexoes = estado.aluno(usuario.id).reflexoes;
    const lembrete = aulasVisiveis
      .flatMap((aula) => {
        const registro = registros.get(aula.resumo.id);
        const acao = acaoDoAplique(aula);
        if (
          registro === undefined ||
          registro.concluidaEm === null ||
          acao === null ||
          reflexoes.some((reflexao) => reflexao.aulaId === aula.resumo.id) ||
          agora.getTime() - registro.concluidaEm.getTime() >
            JANELA_LEMBRETE_DIAS * DIA_MS
        ) {
          return [];
        }
        return [{ aula, acao, quando: registro.concluidaEm.getTime() }];
      })
      .sort((a, b) => b.quando - a.quando)[0];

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
      lembreteReflexao:
        lembrete === undefined
          ? null
          : {
              aulaId: lembrete.aula.resumo.id,
              cursoId: lembrete.aula.cursoId,
              acao: lembrete.acao,
              origem: ORIGEM_PROGRESSO,
            },
      recomendados: decisao.recomendados.slice(0, MAXIMO_RECOMENDADOS),
    };
  };

  const projetarInicio = async (
    usuario: UsuarioMock, agora: Date, configuracao: ConfiguracaoDaProjecao,
  ) => inicio(usuario, agora, await agendaFuturaDoAluno(usuario.empresaId, agora), configuracao);
  const projetarOrdem = (
    usuario: UsuarioMock, agora: Date, configuracao: ConfiguracaoDaProjecao,
  ) => decidir(usuario, agora, configuracao).ordem;

  const roteador = {
    identidade: {
      chavesApi: chavesApi.criarRotas(definidores),
      membrosDaEmpresa: criarRotaMembrosDaEmpresaMock(
        autenticada,
        usuariosMock,
        saida,
      ),
      entrar: publica(contrato.identidade.entrar).handler(
        async ({ input, errors }) => {
          const email = input.email.trim().toLowerCase();
          const hash = await resumoDaSenha(email, input.senha);
          const usuario = usuariosMock.find(
            (item) => item.email === email && item.senhaHash === hash,
          );
          if (usuario === undefined) {
            throw errors.NAO_AUTENTICADO({
              message: "E-mail ou senha incorretos",
            });
          }
          const token = crypto.randomUUID();
          sessoes.set(token, usuario.id);
          cookie.gravar(token);
          return sessaoDe(usuario);
        },
      ),
      sair: autenticada(contrato.identidade.sair).handler(() => {
        const token = cookie.ler();
        if (token !== null) sessoes.delete(token);
        cookie.gravar(null);
        return null;
      }),
      sessaoAtual: autenticada(contrato.identidade.sessaoAtual).handler(
        ({ context }) => sessaoDe(usuarioDe(context.usuarioId)),
      ),
      perfil: autenticada(contrato.identidade.perfil).handler(({ context }) => {
        const usuario = usuarioDe(context.usuarioId);
        return { nome: usuario.nome, email: usuario.email };
      }),
      pedirRedefinicaoSenha: publica(
        contrato.identidade.pedirRedefinicaoSenha,
      ).handler(() => null),
    },
    empresas: mockEmpresas,
    configuracao: mockConfiguracao.router,
    privacidade: mockPrivacidade,
    eventosAoVivo: mockEventosAoVivo,
    ...mockConteudo,
    tutor: criarRotasTutorMock(definidores, {
      mascarar: async (_contexto, texto) => {
        const { saida: mascara } = aplicarMascaramento(texto);
        return {
          texto: mascara.texto,
          houveMascara: mascara.tiposMascarados.length > 0,
        };
      },
      fontesDisponiveis: async (contexto) => [
        ...fontesDasAulasTutorMock(
          estado
            .cursosDaEmpresa(contexto.empresaId)
            .flatMap((curso) => curso.aulas),
        ),
        ...fontesDosDocumentosTutorMock(acervo.documentosPublicados()),
      ],
      retencaoMs: async () => {
        const { retencao } =
          await createRouterClient(mockEmpresas).configuracao();
        return retencao.conversasTutorDias * DIA_MS;
      },
      publicar: (empresa, ocorridoEm, payload) =>
        saida.registrar(empresa, ocorridoEm, {
          tipo: "tutor.respondido",
          payload,
        }),
    }),
    integracoes: criarMockIntegracoes(definidores, saida),
    bemEstar: criarMockBemEstar(definidores, {
      lerBemEstarLigado: mockConfiguracao.lerBemEstarLigado,
      saida,
      privacidade: createRouterClient(mockPrivacidade),
    }),
    notificacoes: criarMockNotificacoes(definidores, {
      saida,
      alunosDaEmpresa: (empresaId) =>
        usuariosMock
          .filter(
            (usuario) =>
              usuario.empresaId === empresaId &&
              usuario.papeis.includes("aluno"),
          )
          .map((usuario) => usuario.id),
      lembreteDaAula: (aulaId) => {
        const aula = catalogo.aulas.get(aulaId);
        if (aula === undefined)
          throw new Error(`Aula concluída fora do catálogo: ${aulaId}`);
        const acao = acaoDoAplique(aula);
        return acao === null ? null : { titulo: aula.resumo.titulo, acao };
      },
      eventosAoVivo: clienteEventosAoVivo,
    }),
    // O Conteúdo deste mock ainda não registra arquivos de mídia por id, então
    // nenhum pedido de leitura do catálogo pode ser autorizado aqui.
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
          );
        },
      ),
    },
    conteudo: {
      catalogo: autenticada(contrato.conteudo.catalogo).handler(
        async ({ context }) => ({
          jornadas: agruparPorJornada(
            usuarioDe(context.usuarioId),
            await agendaFutura(new Date()),
          ),
        }),
      ),
      jornada: autenticada(contrato.conteudo.jornada).handler(
        async ({ input, context, errors }) => {
          const jornada = agruparPorJornada(
            usuarioDe(context.usuarioId),
            await agendaFutura(new Date()),
          ).find((item) => item.jornada.id === input.jornadaId);
          if (jornada === undefined) throw errors.NAO_ENCONTRADO();
          return jornada;
        },
      ),
      curso: autenticada(contrato.conteudo.curso).handler(
        async ({ input, context, errors }) => {
          const usuario = usuarioDe(context.usuarioId);
          const curso = cursoVisivel(usuario, input.cursoId);
          if (curso === undefined) throw errors.NAO_ENCONTRADO();
          return {
            curso: {
              ...curso.base,
              encontro: encontroDoCurso(await agendaFutura(new Date()), curso),
            },
            jornada: jornadaDe(curso),
          };
        },
      ),
      aula: autenticada(contrato.conteudo.aula).handler(
        ({ input, context, errors }) => {
          const usuario = usuarioDe(context.usuarioId);
          const aula = aulaVisivel(usuario, input.aulaId);
          if (aula === undefined) throw errors.NAO_ENCONTRADO();
          const curso = cursoVisivel(usuario, aula.cursoId);
          if (curso === undefined) throw errors.NAO_ENCONTRADO();
          const anterior = curso.aulas[aula.posicaoNoCurso - 1];
          const proxima = curso.aulas[aula.posicaoNoCurso + 1];
          return {
            aula: aula.publicada,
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
      matricular: autenticada(contrato.progresso.matricular).handler(
        ({ input, context, errors }) => {
          const usuario = usuarioDe(context.usuarioId);
          const curso = cursoVisivel(usuario, input.cursoId);
          if (curso === undefined) throw errors.NAO_ENCONTRADO();
          estado.matricular(usuario.id, curso, new Date());
          return estado.progressoCurso(usuario.id, curso);
        },
      ),
      meu: autenticada(contrato.progresso.meu).handler(({ context }) => {
        const usuario = usuarioDe(context.usuarioId);
        const agora = new Date();
        const cursos = cursosVisiveis(usuario)
          .map((curso) => estado.progressoCurso(usuario.id, curso))
          .filter((progresso) => progresso.matricula !== null);
        const registros = estado.registros(usuario.id);
        const minutosEstudados = [...registros.entries()].reduce(
          (total, [aulaId, registro]) => {
            const aula = catalogo.aulas.get(aulaId);
            return registro.situacao === "concluida" && aula !== undefined
              ? total + aula.resumo.duracaoMinutos
              : total;
          },
          0,
        );
        const aluno = estado.aluno(usuario.id);
        return {
          totais: {
            aulasConcluidas: [...registros.values()].filter(
              (registro) => registro.situacao === "concluida",
            ).length,
            cursosConcluidos: cursos.filter(
              (progresso) => progresso.aulasConcluidas === progresso.totalAulas,
            ).length,
            minutosEstudados,
          },
          metaSemanal: estado.metaSemanal(usuario.id, agora),
          cursos,
          certificados: [...aluno.certificados].reverse(),
          reflexoes: [...aluno.reflexoes].sort((a, b) =>
            b.enviadaEm.localeCompare(a.enviadaEm),
          ),
        };
      }),
      doCurso: autenticada(contrato.progresso.doCurso).handler(
        ({ input, context, errors }) => {
          const usuario = usuarioDe(context.usuarioId);
          const curso = cursoVisivel(usuario, input.cursoId);
          if (curso === undefined) throw errors.NAO_ENCONTRADO();
          return estado.progressoCurso(usuario.id, curso);
        },
      ),
      daAula: autenticada(contrato.progresso.daAula).handler(
        ({ input, context, errors }) => {
          const aula = aulaVisivel(usuarioDe(context.usuarioId), input.aulaId);
          if (aula === undefined) throw errors.NAO_ENCONTRADO();
          return estado.progressoAula(context.usuarioId, aula);
        },
      ),
      concluirAulaTexto: autenticada(
        contrato.progresso.concluirAulaTexto,
      ).handler(({ input, context, errors }) => {
        const aula = aulaVisivel(usuarioDe(context.usuarioId), input.aulaId);
        if (aula === undefined) throw errors.NAO_ENCONTRADO();
        if (aula.publicada.tipo !== "texto") {
          throw errors.CONFLITO({
            message: "Só aulas de texto são concluídas diretamente",
          });
        }
        const certificadosEmitidos = estado.concluirTexto(
          context.usuarioId,
          aula,
          new Date(),
        );
        return {
          progresso: estado.progressoAula(context.usuarioId, aula),
          certificadosEmitidos,
        };
      }),
      registrarAvancoVideo: autenticada(
        contrato.progresso.registrarAvancoVideo,
      ).handler(({ input, context, errors }) => {
        const aula = aulaVisivel(usuarioDe(context.usuarioId), input.aulaId);
        if (aula === undefined) throw errors.NAO_ENCONTRADO();
        if (aula.publicada.tipo !== "video") {
          throw errors.CONFLITO({
            message: "Só aulas de vídeo têm avanço de reprodução",
          });
        }
        const certificadosEmitidos = estado.registrarVideo(
          context.usuarioId,
          aula,
          input.posicaoSegundos,
          input.trechos,
          new Date(),
        );
        return {
          progresso: estado.progressoAula(context.usuarioId, aula),
          certificadosEmitidos,
        };
      }),
      enviarReflexao: autenticada(contrato.progresso.enviarReflexao).handler(
        ({ input, context, errors }) => {
          const aula = aulaVisivel(usuarioDe(context.usuarioId), input.aulaId);
          if (aula === undefined) throw errors.NAO_ENCONTRADO();
          return estado.enviarReflexao(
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
        estado.definirMeta(context.usuarioId, input.aulasPorSemana);
        return estado.metaSemanal(context.usuarioId, new Date());
      }),
      selo: publica(contrato.progresso.selo).handler(({ input, errors }) => {
        for (const aluno of estado.alunos()) {
          const certificado = aluno.certificados.find(
            (item) => item.codigoSelo === input.codigoSelo,
          );
          if (certificado === undefined) continue;
          const titulo =
            certificado.tipo === "curso"
              ? catalogo.cursos.get(certificado.cursoId)?.base.titulo
              : catalogo.jornadas.find(
                  (jornada) => jornada.id === certificado.jornadaId,
                )?.nome;
          if (titulo === undefined) {
            throw new Error(
              `Certificado ${certificado.id} cita conteúdo fora do catálogo`,
            );
          }
          return {
            codigoSelo: certificado.codigoSelo,
            tipo: certificado.tipo,
            titulo: certificado.tipo === "curso" ? titulo : `Jornada ${titulo}`,
            pessoa: aluno.usuario.nome,
            emitidoEm: certificado.emitidoEm,
          };
        }
        throw errors.NAO_ENCONTRADO();
      }),
    },
    recomendacao: {
      porQue: autenticada(contrato.recomendacao.porQue).handler(
        async ({ context, input, errors }) => {
          if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
          const ordem = await projetarOrdem(
            usuarioDe(context.usuarioId),
            new Date(),
            await clienteConfiguracao.minhaConfiguracao({}),
          );
          const curso = ordem.cursos.find(
            ({ cursoId }) => cursoId === input.cursoId,
          );
          if (curso === undefined) throw errors.NAO_ENCONTRADO();
          return {
            cursoId: curso.cursoId,
            textoVisivel: curso.origem.textoVisivel,
          };
        },
      ),
      ...criarRotasVisaoAluno(autenticada, {
        usuarios: () => usuariosMock,
        inicio: async (usuario, agora) => projetarInicio(usuario, agora, await configuracaoDaVisao(usuario)),
        ordemCatalogo: async (usuario, agora) => projetarOrdem(usuario, agora, await configuracaoDaVisao(usuario)),
        saida,
      }),
      inicio: autenticada(contrato.recomendacao.inicio).handler(async ({ context }) =>
        projetarInicio(usuarioDe(context.usuarioId), new Date(), await clienteConfiguracao.minhaConfiguracao({})),
      ),
      ordemCatalogo: autenticada(contrato.recomendacao.ordemCatalogo).handler(
        async ({ context }) =>
          projetarOrdem(usuarioDe(context.usuarioId), new Date(), await clienteConfiguracao.minhaConfiguracao({})),
      ),
      perfilInicial: autenticada(contrato.recomendacao.perfilInicial).handler(
        ({ context }) => perfis.ler(context.usuarioId),
      ),
      responderPerfilInicial: autenticada(
        contrato.recomendacao.responderPerfilInicial,
      ).handler(async ({ context, input, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        const configuracao = await clienteConfiguracao.minhaConfiguracao({});
        const usuario = usuarioDe(context.usuarioId);
        const resultado = perfis.responder(
          usuario.id,
          input,
          cursosVisiveis(usuario),
        );
        const agora = new Date();
        recomendacao.registrar(
          usuario.empresaId,
          usuario.id,
          agora,
          decidir(usuario, agora, configuracao).primeiraPrioridade,
        );
        return resultado;
      }),
    },
  };
  return { roteador, receberUpload: midia.receberUpload };
};

export const criarMock = (...args: Parameters<typeof criarMockComUpload>) =>
  criarMockComUpload(...args).roteador;

export type RoteadorMock = ReturnType<typeof criarMock>;
