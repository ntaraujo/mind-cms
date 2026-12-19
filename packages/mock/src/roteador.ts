import { implement } from "@orpc/server";

import {
  contrato,
  type AulaId,
  type CursoResumo,
  type InicioAluno,
  type Jornada,
  type JornadaComCursos,
  type SessaoAtual,
  type UsuarioId,
} from "@mind/contrato";

import {
  montarCatalogo,
  type AulaCatalogo,
  type CursoCatalogo,
} from "./dados/catalogo";
import {
  regrasRecomendacao,
  usuariosMock,
  type UsuarioMock,
} from "./dados/contas";
import { EstadoProgresso } from "./estado";

/**
 * O que um cookie de sessão faz num servidor: guardar e devolver o token.
 * No navegador o mock guarda em memória; como servidor HTTP, num cookie real.
 */
export interface CookieSessao {
  ler(): string | null;
  gravar(token: string | null): void;
}

export interface ContextoMock {
  readonly cookie: CookieSessao;
}

const DIA_MS = 24 * 60 * 60 * 1000;
const JANELA_LEMBRETE_DIAS = 10;
const MAXIMO_RECOMENDADOS = 3;

const isoData = (data: Date): string =>
  `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;

const proximaOcorrencia = (
  agora: Date,
  diaDaSemana: number,
  hora: number,
): Date => {
  const data = new Date(agora);
  data.setHours(hora, 0, 0, 0);
  const dias = (diaDaSemana - data.getDay() + 7) % 7;
  data.setDate(data.getDate() + dias);
  if (data.getTime() <= agora.getTime()) data.setDate(data.getDate() + 7);
  return data;
};

/** SHA-256 de `email:senha` em hexadecimal, o mesmo formato de `senhaHash`. */
const resumoDaSenha = async (email: string, senha: string): Promise<string> => {
  const bytes = new TextEncoder().encode(`${email}:${senha}`);
  const resumo = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(resumo, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
};

export const criarRoteadorMock = () => {
  const catalogo = montarCatalogo();
  const estado = new EstadoProgresso(catalogo, usuariosMock);
  const sessoes = new Map<string, UsuarioId>();
  const os = implement(contrato).$context<ContextoMock>();

  const sessaoDe = (usuario: UsuarioMock): SessaoAtual => ({
    contexto: {
      usuarioId: usuario.id,
      empresaId: usuario.empresaId,
      papeis: usuario.papeis,
    },
    nome: usuario.nome,
    email: usuario.email,
    empresaNome: estado.empresa(usuario.empresaId).nome,
  });

  /** A borda: sem sessão válida, a rota autenticada não roda. */
  const usuarioDaSessao = (context: ContextoMock): UsuarioMock | null => {
    const token = context.cookie.ler();
    if (token === null) return null;
    const usuarioId = sessoes.get(token);
    if (usuarioId === undefined) return null;
    return estado.aluno(usuarioId).usuario;
  };

  const jornadaDe = (curso: CursoCatalogo): Jornada => {
    const jornada = catalogo.jornadas.find(
      (item) => item.id === curso.resumo.jornadaId,
    );
    if (jornada === undefined) {
      throw new Error(
        `Curso ${curso.resumo.id} aponta para jornada inexistente`,
      );
    }
    return jornada;
  };

  const cursosVisiveis = (usuario: UsuarioMock) =>
    estado.cursosDaEmpresa(usuario.empresaId);

  const cursoVisivel = (
    usuario: UsuarioMock,
    cursoId: string,
  ): CursoCatalogo | null =>
    cursosVisiveis(usuario).find((curso) => curso.resumo.id === cursoId) ??
    null;

  const aulaVisivel = (
    usuario: UsuarioMock,
    aulaId: AulaId,
  ): AulaCatalogo | null => {
    const aula = catalogo.aulas.get(aulaId);
    if (aula === undefined) return null;
    return cursoVisivel(usuario, aula.cursoId) === null ? null : aula;
  };

  const agruparPorJornada = (usuario: UsuarioMock): JornadaComCursos[] =>
    catalogo.jornadas.map((jornada) => ({
      jornada,
      cursos: cursosVisiveis(usuario)
        .filter((curso) => curso.resumo.jornadaId === jornada.id)
        .map((curso): CursoResumo => curso.resumo),
    }));

  const concluido = (usuario: UsuarioMock, curso: CursoCatalogo) => {
    const progresso = estado.progressoCurso(usuario.id, curso);
    return progresso.aulasConcluidas === progresso.totalAulas;
  };

  const inicio = (usuario: UsuarioMock, agora: Date): InicioAluno => {
    const empresa = estado.empresa(usuario.empresaId);
    const visiveis = cursosVisiveis(usuario);
    const registros = estado.registros(usuario.id);

    const obrigatorios = empresa.obrigatorios.flatMap((obrigatorio) => {
      const curso = visiveis.find(
        (item) => item.resumo.id === `curso-${obrigatorio.cursoSlug}`,
      );
      if (curso === undefined || concluido(usuario, curso)) return [];
      return [
        {
          cursoId: curso.resumo.id,
          prazo: isoData(
            new Date(agora.getTime() + obrigatorio.prazoEmDias * DIA_MS),
          ),
          textoVisivel: obrigatorio.textoVisivel,
        },
      ];
    });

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
    const continuarAula =
      emAndamento[0]?.aula ?? proximaDoCursoRecente[0]?.aula;

    const lembrete = aulasVisiveis
      .flatMap((aula) => {
        const registro = registros.get(aula.resumo.id);
        const aplique = aula.publicada.blocos.find(
          (bloco) => bloco.tipo === "aplique",
        );
        const refletiu = estado
          .aluno(usuario.id)
          .reflexoes.some((reflexao) => reflexao.aulaId === aula.resumo.id);
        if (
          registro === undefined ||
          registro.concluidaEm === null ||
          aplique === undefined ||
          aplique.tipo !== "aplique" ||
          refletiu ||
          agora.getTime() - registro.concluidaEm.getTime() >
            JANELA_LEMBRETE_DIAS * DIA_MS
        ) {
          return [];
        }
        return [
          {
            aula,
            acao: aplique.titulo,
            quando: registro.concluidaEm.getTime(),
          },
        ];
      })
      .sort((a, b) => b.quando - a.quando)[0];

    const naoIniciado = (curso: CursoCatalogo) =>
      curso.aulas.every((aula) => !registros.has(aula.resumo.id));
    const obrigatorioIds = new Set<string>(
      obrigatorios.map((item) => item.cursoId),
    );
    const candidatos = visiveis.filter(
      (curso) => naoIniciado(curso) && !obrigatorioIds.has(curso.resumo.id),
    );
    const recomendados: { cursoId: CursoResumo["id"]; motivo: string }[] = [];
    for (const regra of regrasRecomendacao) {
      if (!usuario.objetivos.includes(regra.objetivo)) continue;
      const curso = candidatos.find(
        (item) => item.resumo.id === `curso-${regra.cursoSlug}`,
      );
      if (
        curso === undefined ||
        recomendados.some((item) => item.cursoId === curso.resumo.id)
      ) {
        continue;
      }
      recomendados.push({ cursoId: curso.resumo.id, motivo: regra.motivo });
    }
    // Regra interna depois das cadastradas: o primeiro curso de cada jornada ainda não começada.
    for (const jornada of catalogo.jornadas) {
      const curso = candidatos.find(
        (item) => item.resumo.jornadaId === jornada.id,
      );
      if (
        curso === undefined ||
        recomendados.some((item) => item.cursoId === curso.resumo.id)
      ) {
        continue;
      }
      recomendados.push({
        cursoId: curso.resumo.id,
        motivo: `Um bom começo para a jornada ${jornada.nome} · ${jornada.tema}.`,
      });
    }

    const evento = empresa.proximoEvento;
    const jornadaEvento = catalogo.jornadas.find(
      (item) => item.pilar === evento.pilar,
    );

    return {
      obrigatorios,
      continuar:
        continuarAula === undefined
          ? null
          : { aulaId: continuarAula.resumo.id, cursoId: continuarAula.cursoId },
      proximoEvento:
        jornadaEvento === undefined
          ? null
          : {
              id: evento.id,
              jornadaId: jornadaEvento.id,
              titulo: evento.titulo,
              inicio: proximaOcorrencia(
                agora,
                evento.diaDaSemana,
                evento.hora,
              ).toISOString(),
              duracaoMinutos: evento.duracaoMinutos,
              modalidade: evento.modalidade,
              local: evento.local,
            },
      lembreteReflexao:
        lembrete === undefined
          ? null
          : {
              aulaId: lembrete.aula.resumo.id,
              cursoId: lembrete.aula.cursoId,
              acao: lembrete.acao,
            },
      recomendados: recomendados.slice(0, MAXIMO_RECOMENDADOS),
    };
  };

  return os.router({
    identidade: {
      entrar: os.identidade.entrar.handler(
        async ({ input, context, errors }) => {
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
          context.cookie.gravar(token);
          return sessaoDe(usuario);
        },
      ),
      sair: os.identidade.sair.handler(({ context }) => {
        const token = context.cookie.ler();
        if (token !== null) sessoes.delete(token);
        context.cookie.gravar(null);
        return null;
      }),
      sessaoAtual: os.identidade.sessaoAtual.handler(({ context, errors }) => {
        const usuario = usuarioDaSessao(context);
        if (usuario === null) throw errors.NAO_AUTENTICADO();
        return sessaoDe(usuario);
      }),
    },
    conteudo: {
      catalogo: os.conteudo.catalogo.handler(({ context, errors }) => {
        const usuario = usuarioDaSessao(context);
        if (usuario === null) throw errors.NAO_AUTENTICADO();
        return { jornadas: agruparPorJornada(usuario) };
      }),
      jornada: os.conteudo.jornada.handler(({ input, context, errors }) => {
        const usuario = usuarioDaSessao(context);
        if (usuario === null) throw errors.NAO_AUTENTICADO();
        const jornada = agruparPorJornada(usuario).find(
          (item) => item.jornada.id === input.jornadaId,
        );
        if (jornada === undefined) throw errors.NAO_ENCONTRADO();
        return jornada;
      }),
      curso: os.conteudo.curso.handler(({ input, context, errors }) => {
        const usuario = usuarioDaSessao(context);
        if (usuario === null) throw errors.NAO_AUTENTICADO();
        const curso = cursoVisivel(usuario, input.cursoId);
        if (curso === null) throw errors.NAO_ENCONTRADO();
        return { curso: curso.detalhe, jornada: jornadaDe(curso) };
      }),
      aula: os.conteudo.aula.handler(({ input, context, errors }) => {
        const usuario = usuarioDaSessao(context);
        if (usuario === null) throw errors.NAO_AUTENTICADO();
        const aula = aulaVisivel(usuario, input.aulaId);
        const curso =
          aula === null ? null : cursoVisivel(usuario, aula.cursoId);
        if (aula === null || curso === null) throw errors.NAO_ENCONTRADO();
        const anterior = curso.aulas[aula.posicaoNoCurso - 1];
        const proxima = curso.aulas[aula.posicaoNoCurso + 1];
        return {
          aula: aula.publicada,
          curso: {
            id: curso.resumo.id,
            titulo: curso.resumo.titulo,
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
      }),
    },
    progresso: {
      meu: os.progresso.meu.handler(({ context, errors }) => {
        const usuario = usuarioDaSessao(context);
        if (usuario === null) throw errors.NAO_AUTENTICADO();
        const agora = new Date();
        const cursos = cursosVisiveis(usuario)
          .map((curso) => estado.progressoCurso(usuario.id, curso))
          .filter((progresso) => progresso.ultimaAtividadeEm !== null);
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
      doCurso: os.progresso.doCurso.handler(({ input, context, errors }) => {
        const usuario = usuarioDaSessao(context);
        if (usuario === null) throw errors.NAO_AUTENTICADO();
        const curso = cursoVisivel(usuario, input.cursoId);
        if (curso === null) throw errors.NAO_ENCONTRADO();
        return estado.progressoCurso(usuario.id, curso);
      }),
      daAula: os.progresso.daAula.handler(({ input, context, errors }) => {
        const usuario = usuarioDaSessao(context);
        if (usuario === null) throw errors.NAO_AUTENTICADO();
        const aula = aulaVisivel(usuario, input.aulaId);
        if (aula === null) throw errors.NAO_ENCONTRADO();
        return estado.progressoAula(usuario.id, aula);
      }),
      iniciarAula: os.progresso.iniciarAula.handler(
        ({ input, context, errors }) => {
          const usuario = usuarioDaSessao(context);
          if (usuario === null) throw errors.NAO_AUTENTICADO();
          const aula = aulaVisivel(usuario, input.aulaId);
          if (aula === null) throw errors.NAO_ENCONTRADO();
          estado.iniciar(usuario.id, aula, new Date());
          return {
            progresso: estado.progressoAula(usuario.id, aula),
            certificadosEmitidos: [],
          };
        },
      ),
      concluirAulaTexto: os.progresso.concluirAulaTexto.handler(
        ({ input, context, errors }) => {
          const usuario = usuarioDaSessao(context);
          if (usuario === null) throw errors.NAO_AUTENTICADO();
          const aula = aulaVisivel(usuario, input.aulaId);
          if (aula === null) throw errors.NAO_ENCONTRADO();
          if (aula.publicada.formato !== "texto") {
            throw errors.CONFLITO({
              message: "Aula de vídeo conclui pela parte assistida",
            });
          }
          const certificadosEmitidos = estado.concluirTexto(
            usuario.id,
            aula,
            new Date(),
          );
          return {
            progresso: estado.progressoAula(usuario.id, aula),
            certificadosEmitidos,
          };
        },
      ),
      registrarAvancoVideo: os.progresso.registrarAvancoVideo.handler(
        ({ input, context, errors }) => {
          const usuario = usuarioDaSessao(context);
          if (usuario === null) throw errors.NAO_AUTENTICADO();
          const aula = aulaVisivel(usuario, input.aulaId);
          if (aula === null) throw errors.NAO_ENCONTRADO();
          if (aula.publicada.formato !== "video") {
            throw errors.CONFLITO({
              message: "Aula de texto não tem avanço de vídeo",
            });
          }
          const certificadosEmitidos = estado.registrarVideo(
            usuario.id,
            aula,
            aula.publicada.video.duracaoSegundos,
            input.posicaoSegundos,
            input.trechos,
            new Date(),
          );
          return {
            progresso: estado.progressoAula(usuario.id, aula),
            certificadosEmitidos,
          };
        },
      ),
      definirMetaSemanal: os.progresso.definirMetaSemanal.handler(
        ({ input, context, errors }) => {
          const usuario = usuarioDaSessao(context);
          if (usuario === null) throw errors.NAO_AUTENTICADO();
          estado.definirMeta(usuario.id, input.aulasPorSemana);
          return estado.metaSemanal(usuario.id, new Date());
        },
      ),
    },
    recomendacao: {
      inicio: os.recomendacao.inicio.handler(({ context, errors }) => {
        const usuario = usuarioDaSessao(context);
        if (usuario === null) throw errors.NAO_AUTENTICADO();
        return inicio(usuario, new Date());
      }),
    },
  });
};

export type RoteadorMock = ReturnType<typeof criarRoteadorMock>;
