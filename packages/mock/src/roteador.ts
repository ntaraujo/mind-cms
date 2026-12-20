import { ORPCError, createRouterClient } from "@orpc/server";
import { criarAcervoMock } from "./conteudo-dados";
import { criarMockConteudo } from "./conteudo";

import {
  aplicarMascaramento,
  consentiuTemasReflexao,
  padroesConfiguracao,
  contrato,
  errosBase,
  eventoEncerrado,
  encontrosDosCursos,
  eventoNoPacote,
  sessaoNoPacote,
  type ContextoAutenticado,
  type RemoverTitularCliente,
  type RotaImplementavel,
  type AulaId,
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
  type Sobrescrita,
  type UsuarioId,
} from "@mind/contrato";

import { criarDefinidores, type ResolvedorContextos } from "./contexto";
import {
  acaoDoAplique,
  type ArquivosConteudo,
  type AulaCatalogo,
  type CursoCatalogo,
} from "./dados/catalogo";
import {
  regrasRecomendacao,
  usuariosMock,
  type UsuarioMock,
} from "./dados/contas";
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
const LIMITE_PADRAO = padroesConfiguracao.limiteConclusaoVideo.valor;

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
const origemRegra = (regra: string, textoVisivel: string): Origem => ({
  camada: "global",
  definidaPor: `regra de recomendação: ${regra}`,
  textoVisivel,
});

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
  const partida = new Date();
  const estado = new EstadoProgresso(catalogo, empresas, usuariosMock, saida);
  const origemConfigurada = (reg: Sobrescrita): Origem => ({
    camada: reg.alvo.camada,
    definidaPor:
      reg.origem.tipo === "usuario"
        ? estado.aluno(reg.origem.usuarioId).usuario.nome
        : reg.origem.tipo === "chaveApi"
          ? "Integração da empresa"
          : reg.alvo.camada === "global"
            ? "Configuração da plataforma"
            : estado.nomeDaEmpresa(reg.alvo.empresaId),
    textoVisivel: reg.textoVisivel,
  });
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
  const { publica, autenticada } = definidores;
  const rotaProgressoAluno = <T extends RotaImplementavel<"autenticado">>(
    rota: T,
  ) =>
    autenticada(rota).use(({ context, errors, next }) => {
      if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
      return next();
    });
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
  const clienteConfiguracao = createRouterClient(mockConfiguracao.router);
  const configuracaoDoAluno = () => clienteConfiguracao.minhaConfiguracao({});
  const mockPrivacidade = criarMockPrivacidade(
    resolver,
    removerTitularNaoIntegrado,
    saida,
    async (empresaId) =>
      (await clienteEmpresas.listar()).some(({ id }) => id === empresaId),
  );
  const clientePrivacidade = createRouterClient(mockPrivacidade);
  const empresaExiste = (empresaId: EmpresaId) =>
    clienteEmpresas.existe({ empresaId });
  const midia = criarMidiaMock(
    definidores,
    () => "indisponivel",
    resolver.autenticado,
    cookie.ler,
    saida,
    empresaExiste,
  );
  const clienteMidia = createRouterClient(midia.rotas);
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
    empresaExiste,
    clienteMidia.verificarGravacao,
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

  const concluido = (usuario: UsuarioMock, curso: CursoCatalogo) => {
    const progresso = estado.progressoCurso(usuario.id, curso, LIMITE_PADRAO);
    return progresso.aulasConcluidas === progresso.totalAulas;
  };

  const priorizados = (
    candidatos: readonly CursoCatalogo[],
    atribuicoes: readonly Sobrescrita[],
  ) => {
    const lista: { cursoId: CursoId; motivo: string | null; origem: Origem }[] =
      [];
    const prioridades = atribuicoes
      .flatMap((reg) =>
        reg.dado.chave === "prioridadeTrilha"
          ? [
              {
                reg,
                objeto: reg.dado.valor.objeto,
                prioridade: reg.dado.valor.prioridade,
              },
            ]
          : [],
      )
      .sort((a, b) => b.prioridade - a.prioridade);
    for (const { reg, objeto } of prioridades) {
      for (const curso of candidatos) {
        const corresponde =
          objeto.tipo === "curso"
            ? objeto.cursoId === curso.base.id
            : objeto.jornadaId === curso.base.jornadaId;
        if (
          !corresponde ||
          lista.some((item) => item.cursoId === curso.base.id)
        )
          continue;
        lista.push({
          cursoId: curso.base.id,
          motivo: reg.textoVisivel,
          origem: origemConfigurada(reg),
        });
      }
    }
    return lista;
  };

  const recomendados = (
    usuario: UsuarioMock,
    excluir: ReadonlySet<CursoId>,
    atribuicoes: readonly Sobrescrita[],
  ) => {
    const registros = estado.registros(usuario.id);
    const naoIniciado = (curso: CursoCatalogo) =>
      curso.aulas.every((aula) => !registros.has(aula.resumo.id));
    const candidatos = cursosVisiveis(usuario).filter(
      (curso) => naoIniciado(curso) && !excluir.has(curso.base.id),
    );
    const prioridades = priorizados(candidatos, atribuicoes);
    const cursosPriorizados = new Set(
      prioridades.map(({ cursoId }) => cursoId),
    );
    const lista: InicioAluno["recomendados"][number][] = prioridades.flatMap(
      ({ cursoId, motivo, origem }) =>
        motivo === null ? [] : [{ cursoId, motivo, origem }],
    );
    const objetivos = perfis.objetivos(usuario.id);
    for (const regra of regrasRecomendacao) {
      if (!objetivos.includes(regra.objetivo)) continue;
      const curso = candidatos.find((item) => item.slug === regra.cursoSlug);
      if (
        curso === undefined ||
        cursosPriorizados.has(curso.base.id) ||
        lista.some((item) => item.cursoId === curso.base.id)
      ) {
        continue;
      }
      lista.push({
        cursoId: curso.base.id,
        motivo: regra.motivo,
        origem: origemRegra(`objetivo ${regra.objetivo}`, regra.motivo),
      });
    }
    for (const jornada of catalogo.jornadas) {
      const curso = candidatos.find(
        (item) => item.base.jornadaId === jornada.id,
      );
      if (
        curso === undefined ||
        cursosPriorizados.has(curso.base.id) ||
        lista.some((item) => item.cursoId === curso.base.id)
      ) {
        continue;
      }
      const motivo = `Um bom começo para a jornada ${jornada.nome} · ${jornada.tema}.`;
      lista.push({
        cursoId: curso.base.id,
        motivo,
        origem: {
          camada: "padrao",
          definidaPor: "primeiro curso de jornada não começada",
          textoVisivel: motivo,
        },
      });
    }
    return lista;
  };

  const inicio = (
    usuario: UsuarioMock,
    agora: Date,
    agenda: AgendaFutura,
    atribuicoes: readonly Sobrescrita[],
  ): InicioAluno => {
    const visiveis = cursosVisiveis(usuario);
    const registros = estado.registros(usuario.id);

    const obrigatorios = atribuicoes.flatMap(
      (reg): InicioAluno["obrigatorios"][number][] => {
        if (reg.dado.chave !== "trilhaObrigatoria") return [];
        const { objeto, prazoEm } = reg.dado.valor;
        const curso = visiveis.find((item) => item.base.id === objeto.cursoId);
        if (curso === undefined || concluido(usuario, curso)) return [];
        return [
          {
            cursoId: objeto.cursoId,
            prazo: prazoEm,
            origem: origemConfigurada(reg),
          },
        ];
      },
    );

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
        const progresso = estado.progressoCurso(
          usuario.id,
          curso,
          LIMITE_PADRAO,
        );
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
      obrigatorios,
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
      recomendados: recomendados(
        usuario,
        new Set(obrigatorios.map((item) => item.cursoId)),
        atribuicoes,
      ).slice(0, MAXIMO_RECOMENDADOS),
    };
  };

  /** Obrigatórios, prioridades, recomendados e por fim a ordem da jornada. */
  const ordemCatalogo = (
    usuario: UsuarioMock,
    agora: Date,
    agenda: AgendaFutura,
  ) => {
    const atribuicoes = mockConfiguracao.efetivas(
      usuario.empresaId,
      usuario.id,
      agora,
    );
    const dados = inicio(usuario, agora, agenda, atribuicoes);
    const vistos = new Set<CursoId>();
    const ordem: { cursoId: CursoId; origem: Origem }[] = [];
    const incluir = (cursoId: CursoId, origem: Origem) => {
      if (vistos.has(cursoId)) return;
      vistos.add(cursoId);
      ordem.push({ cursoId, origem });
    };
    for (const item of dados.obrigatorios) incluir(item.cursoId, item.origem);
    for (const item of priorizados(cursosVisiveis(usuario), atribuicoes)) {
      incluir(item.cursoId, item.origem);
    }
    for (const item of recomendados(usuario, vistos, [])) {
      incluir(item.cursoId, item.origem);
    }
    for (const curso of cursosVisiveis(usuario)) {
      incluir(curso.base.id, {
        camada: "padrao",
        definidaPor: "ordem sugerida da jornada",
        textoVisivel: null,
      });
    }
    return { cursos: ordem };
  };

  // A visão própria e a administrativa usam a mesma projeção do aluno.
  const projetarInicio = async (usuario: UsuarioMock, agora: Date) =>
    inicio(
      usuario,
      agora,
      await agendaFuturaDoAluno(usuario.empresaId, agora),
      mockConfiguracao.efetivas(usuario.empresaId, usuario.id, agora),
    );
  const projetarOrdem = async (usuario: UsuarioMock, agora: Date) =>
    ordemCatalogo(
      usuario,
      agora,
      await agendaFuturaDoAluno(usuario.empresaId, agora),
    );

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
      matricular: rotaProgressoAluno(contrato.progresso.matricular).handler(
        async ({ input, context, errors }) => {
          const usuario = usuarioDe(context.usuarioId);
          const curso = cursoVisivel(usuario, input.cursoId);
          if (curso === undefined) throw errors.NAO_ENCONTRADO();
          const { limiteConclusaoVideo } = await configuracaoDoAluno();
          estado.matricular(usuario.id, curso, new Date());
          return estado.progressoCurso(usuario.id, curso, limiteConclusaoVideo);
        },
      ),
      meu: rotaProgressoAluno(contrato.progresso.meu).handler(
        async ({ context }) => {
          const { limiteConclusaoVideo, metaSemanalPadrao } =
            await configuracaoDoAluno();
          const usuario = usuarioDe(context.usuarioId);
          const agora = new Date();
          const cursos = cursosVisiveis(usuario)
            .map((curso) =>
              estado.progressoCurso(usuario.id, curso, limiteConclusaoVideo),
            )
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
                (progresso) =>
                  progresso.aulasConcluidas === progresso.totalAulas,
              ).length,
              minutosEstudados,
            },
            metaSemanal: estado.metaSemanal(
              usuario.id,
              agora,
              metaSemanalPadrao,
            ),
            cursos,
            conclusoesAulas: estado.conclusoesDasAulas(usuario.id, cursos),
            certificados: [...aluno.certificados].reverse(),
            reflexoes: [...aluno.reflexoes].sort((a, b) =>
              b.enviadaEm.localeCompare(a.enviadaEm),
            ),
          };
        },
      ),
      doCurso: rotaProgressoAluno(contrato.progresso.doCurso).handler(
        async ({ input, context, errors }) => {
          const usuario = usuarioDe(context.usuarioId);
          const curso = cursoVisivel(usuario, input.cursoId);
          if (curso === undefined) throw errors.NAO_ENCONTRADO();
          return estado.progressoCurso(
            usuario.id,
            curso,
            (await configuracaoDoAluno()).limiteConclusaoVideo,
          );
        },
      ),
      daAula: rotaProgressoAluno(contrato.progresso.daAula).handler(
        async ({ input, context, errors }) => {
          const aula = aulaVisivel(usuarioDe(context.usuarioId), input.aulaId);
          if (aula === undefined) throw errors.NAO_ENCONTRADO();
          return estado.progressoAula(
            context.usuarioId,
            aula,
            aula.publicada.tipo === "video"
              ? (await configuracaoDoAluno()).limiteConclusaoVideo
              : LIMITE_PADRAO,
          );
        },
      ),
      concluirAulaTexto: rotaProgressoAluno(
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
          progresso: estado.progressoAula(
            context.usuarioId,
            aula,
            LIMITE_PADRAO,
          ),
          certificadosEmitidos,
        };
      }),
      registrarAvancoVideo: rotaProgressoAluno(
        contrato.progresso.registrarAvancoVideo,
      ).handler(async ({ input, context, errors }) => {
        const aula = aulaVisivel(usuarioDe(context.usuarioId), input.aulaId);
        if (aula === undefined) throw errors.NAO_ENCONTRADO();
        if (aula.publicada.tipo !== "video") {
          throw errors.CONFLITO({
            message: "Só aulas de vídeo têm avanço de reprodução",
          });
        }
        const { limiteConclusaoVideo } = await configuracaoDoAluno();
        const certificadosEmitidos = estado.registrarVideo(
          context.usuarioId,
          aula,
          input.posicaoSegundos,
          input.trechos,
          new Date(),
          limiteConclusaoVideo,
        );
        return {
          progresso: estado.progressoAula(
            context.usuarioId,
            aula,
            limiteConclusaoVideo,
          ),
          certificadosEmitidos,
        };
      }),
      enviarReflexao: rotaProgressoAluno(
        contrato.progresso.enviarReflexao,
      ).handler(async ({ input, context, errors }) => {
        const aula = aulaVisivel(usuarioDe(context.usuarioId), input.aulaId);
        if (aula === undefined) throw errors.NAO_ENCONTRADO();
        if (!aula.publicada.blocos.some((bloco) => bloco.tipo === "reflita")) {
          throw errors.ENTRADA_INVALIDA({
            message: "Esta aula não tem uma pergunta de reflexão",
          });
        }
        const { texto } = await clientePrivacidade.mascararTexto({
          texto: input.texto,
        });
        const { consentimentos } = await clientePrivacidade.minhaPrivacidade();
        return estado.enviarReflexao(
          context.usuarioId,
          aula,
          texto,
          new Date(),
          consentiuTemasReflexao(consentimentos),
        );
      }),
      definirMetaSemanal: rotaProgressoAluno(
        contrato.progresso.definirMetaSemanal,
      ).handler(({ input, context }) => {
        estado.definirMeta(context.usuarioId, input.aulasPorSemana);
        return estado.metaSemanal(
          context.usuarioId,
          new Date(),
          input.aulasPorSemana,
        );
      }),
      lerCertificados: rotaProgressoAluno(
        contrato.progresso.lerCertificados,
      ).handler(({ context }) => ({
        certificados: [...estado.aluno(context.usuarioId).certificados],
      })),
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
      ...criarRotasVisaoAluno(autenticada, {
        usuarios: () => usuariosMock,
        inicio: projetarInicio,
        ordemCatalogo: projetarOrdem,
        saida,
      }),
      inicio: autenticada(contrato.recomendacao.inicio).handler(({ context }) =>
        projetarInicio(usuarioDe(context.usuarioId), new Date()),
      ),
      ordemCatalogo: autenticada(contrato.recomendacao.ordemCatalogo).handler(
        ({ context }) =>
          projetarOrdem(usuarioDe(context.usuarioId), new Date()),
      ),
      perfilInicial: autenticada(contrato.recomendacao.perfilInicial).handler(
        ({ context }) => perfis.ler(context.usuarioId),
      ),
      responderPerfilInicial: autenticada(
        contrato.recomendacao.responderPerfilInicial,
      ).handler(({ context, input }) => {
        const usuario = usuarioDe(context.usuarioId);
        return perfis.responder(usuario.id, input, cursosVisiveis(usuario));
      }),
    },
  };
  return { roteador, receberUpload: midia.receberUpload };
};

export const criarMock = (...args: Parameters<typeof criarMockComUpload>) =>
  criarMockComUpload(...args).roteador;

export type RoteadorMock = ReturnType<typeof criarMock>;
