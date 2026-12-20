import {
  certificadoIdSchema,
  classificarTemaReflexao,
  contrato,
  eventoDominioIdSchema,
  matriculaIdSchema,
  padroesConfiguracao,
  reflexaoIdSchema,
  type AulaId,
  type Certificado,
  type ContextoAutenticado,
  type CursoId,
  type EventoDominio,
  type JornadaId,
  type MatriculaId,
  type MetaSemanal,
  type MinhaConfiguracao,
  type ProgressoAula,
  type ProgressoCurso,
  type Reflexao,
  type SeloPublico,
  type TrechoAssistido,
  type RotaImplementavel,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";

import type { criarDefinidores } from "./contexto";

type AulaMock = {
  id: AulaId;
  duracaoMinutos: number;
  pergunta: string | null;
} & (
  { tipo: "texto" | "ao_vivo" } | { tipo: "video"; duracaoSegundos: number }
);
type CursoMock = {
  id: CursoId;
  titulo: string;
  jornadaId: JornadaId;
  aulas: readonly AulaMock[];
};
type JornadaMock = {
  id: JornadaId;
  titulo: string;
  cursos: readonly CursoMock[];
};

export interface IntegracaoProgressoMock {
  readonly catalogo: (contexto: ContextoAutenticado) => readonly JornadaMock[];
  readonly mascarar: (contexto: ContextoAutenticado, texto: string) => string;
  readonly consentiuTemasReflexao: (
    contexto: ContextoAutenticado,
  ) => Promise<boolean>;
  readonly nome: (contexto: ContextoAutenticado) => string;
  readonly configuracao: (
    contexto: ContextoAutenticado,
  ) => Promise<
    Pick<MinhaConfiguracao, "limiteConclusaoVideo" | "metaSemanalPadrao">
  >;
}

type AulaGravada = {
  iniciadaEm: Date;
  concluidaEm: Date | null;
  atualizadaEm: Date;
  posicao: number;
  trechos: readonly TrechoAssistido[];
};
type MatriculaGravada = {
  id: MatriculaId;
  criadaEm: Date;
  concluidaEm: Date | null;
};
type Dados = {
  matriculas: Map<CursoId, MatriculaGravada>;
  aulas: Map<AulaId, AulaGravada>;
  certificados: Certificado[];
  reflexoes: Reflexao[];
  meta: number | null;
};
type Fato<
  E = Extract<
    EventoDominio,
    {
      tipo:
        | "matricula.criada"
        | "aula.iniciada"
        | "aula.concluida"
        | "curso.concluido"
        | "trilha.concluida"
        | "reflexao.enviada"
        | "certificado.emitido";
    }
  >,
> = E extends EventoDominio ? Pick<E, "tipo" | "payload"> : never;

const dia = 86_400_000;
const naoEncontrado = () => new ORPCError("NAO_ENCONTRADO", { status: 404 });
const conflito = () => new ORPCError("CONFLITO", { status: 409 });
const somar = (trechos: readonly TrechoAssistido[]) =>
  trechos.reduce((total, t) => total + t.fimSegundos - t.inicioSegundos, 0);

const juntar = (trechos: readonly TrechoAssistido[], duracao: number) => {
  const ordenados = trechos
    .map((t) => ({
      inicioSegundos: Math.min(t.inicioSegundos, duracao),
      fimSegundos: Math.min(t.fimSegundos, duracao),
    }))
    .filter((t) => t.fimSegundos > t.inicioSegundos)
    .sort((a, b) => a.inicioSegundos - b.inicioSegundos);
  const unidos: TrechoAssistido[] = [];
  for (const trecho of ordenados) {
    const anterior = unidos.at(-1);
    if (
      anterior !== undefined &&
      anterior.fimSegundos >= trecho.inicioSegundos
    ) {
      anterior.fimSegundos = Math.max(anterior.fimSegundos, trecho.fimSegundos);
    } else unidos.push(trecho);
  }
  return unidos;
};

const projetarAula = (
  aula: AulaMock,
  atual: AulaGravada | undefined,
  limite: number,
): ProgressoAula => {
  const situacao =
    atual === undefined
      ? "nao_iniciada"
      : atual.concluidaEm === null
        ? "em_andamento"
        : "concluida";
  switch (aula.tipo) {
    case "video":
      return {
        aulaId: aula.id,
        tipo: "video",
        situacao,
        posicaoSegundos: atual?.posicao ?? 0,
        fracaoAssistida:
          atual === undefined
            ? 0
            : somar(juntar(atual.trechos, aula.duracaoSegundos)) /
              aula.duracaoSegundos,
        fracaoParaConcluir: limite,
      };
    case "texto":
      return { aulaId: aula.id, tipo: "texto", situacao };
    case "ao_vivo":
      return { aulaId: aula.id, tipo: "ao_vivo", situacao };
  }
};

const projetarCurso = (
  dados: Dados,
  curso: CursoMock,
  limite: number,
): ProgressoCurso => {
  const matricula = dados.matriculas.get(curso.id);
  const aulas = curso.aulas.map((a) =>
    projetarAula(a, dados.aulas.get(a.id), limite),
  );
  const atividade = curso.aulas.reduce(
    (ultima, a) =>
      Math.max(ultima, dados.aulas.get(a.id)?.atualizadaEm.getTime() ?? 0),
    matricula?.criadaEm.getTime() ?? 0,
  );
  return {
    cursoId: curso.id,
    jornadaId: curso.jornadaId,
    matricula:
      matricula === undefined
        ? null
        : {
            cursoId: curso.id,
            matriculadoEm: matricula.criadaEm.toISOString(),
          },
    aulas,
    totalAulas: aulas.length,
    aulasConcluidas: aulas.filter((a) => a.situacao === "concluida").length,
    ultimaAtividadeEm:
      atividade === 0 ? null : new Date(atividade).toISOString(),
  };
};

const projetarMeta = (
  dados: Dados,
  agora: Date,
  metaPadrao: number,
): MetaSemanal => {
  const meiaNoite = Date.UTC(
    agora.getUTCFullYear(),
    agora.getUTCMonth(),
    agora.getUTCDate(),
  );
  const segunda = meiaNoite - ((agora.getUTCDay() + 6) % 7) * dia;
  const concluidas = [...dados.aulas.values()].flatMap((a) =>
    a.concluidaEm === null ? [] : [a.concluidaEm.getTime()],
  );
  const dias = Array.from({ length: 7 }, (_, indice) => {
    const inicio = segunda + indice * dia;
    return {
      data: new Date(inicio).toISOString().slice(0, 10),
      aulasConcluidas: concluidas.filter(
        (instante) => instante >= inicio && instante < inicio + dia,
      ).length,
    };
  });
  return {
    aulasPorSemana: dados.meta === null ? metaPadrao : dados.meta,
    origem: dados.meta === null ? "padrao" : "aluno",
    semana: {
      inicio: new Date(segunda).toISOString().slice(0, 10),
      dias,
      aulasConcluidas: dias.reduce((total, d) => total + d.aulasConcluidas, 0),
    },
  };
};

type Acao =
  | { tipo: "texto" | "ao_vivo" }
  | {
      tipo: "video";
      posicaoSegundos: number;
      trechos: readonly TrechoAssistido[];
    };

export const criarEstadoProgressoMock = (
  integracao: IntegracaoProgressoMock,
) => {
  const pessoas = new Map<string, Dados>();
  const selos = new Map<string, SeloPublico>();
  const saida: Extract<
    EventoDominio,
    {
      tipo:
        | "matricula.criada"
        | "aula.iniciada"
        | "aula.concluida"
        | "curso.concluido"
        | "trilha.concluida"
        | "reflexao.enviada"
        | "certificado.emitido";
    }
  >[] = [];
  const recebimentos = new Set<string>();
  const dadosDe = (contexto: ContextoAutenticado) => {
    const chave = JSON.stringify([contexto.empresaId, contexto.usuarioId]);
    const existente = pessoas.get(chave);
    if (existente !== undefined) return existente;
    const dados: Dados = {
      matriculas: new Map(),
      aulas: new Map(),
      certificados: [],
      reflexoes: [],
      meta: null,
    };
    pessoas.set(chave, dados);
    return dados;
  };
  const emitir = (
    contexto: ContextoAutenticado,
    ocorridoEm: Date,
    fato: Fato,
  ) =>
    saida.push({
      ...fato,
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      empresa: contexto.empresaId,
      versao: 1,
      ocorridoEm: ocorridoEm.toISOString(),
    });
  const localizarCurso = (contexto: ContextoAutenticado, id: CursoId) => {
    const curso = integracao
      .catalogo(contexto)
      .flatMap((j) => j.cursos)
      .find((c) => c.id === id);
    if (curso === undefined) throw naoEncontrado();
    return curso;
  };
  const localizarAula = (contexto: ContextoAutenticado, id: AulaId) => {
    for (const jornada of integracao.catalogo(contexto)) {
      for (const curso of jornada.cursos) {
        const indice = curso.aulas.findIndex((a) => a.id === id);
        const aula = curso.aulas[indice];
        if (aula !== undefined)
          return { aula, curso, jornada, ordemAula: indice + 1 };
      }
    }
    throw naoEncontrado();
  };
  const matricular = (
    contexto: ContextoAutenticado,
    dados: Dados,
    curso: CursoMock,
    agora: Date,
  ) => {
    const existente = dados.matriculas.get(curso.id);
    if (existente !== undefined) return existente;
    const registro = {
      id: matriculaIdSchema.parse(crypto.randomUUID()),
      criadaEm: agora,
      concluidaEm: null,
    };
    dados.matriculas.set(curso.id, registro);
    emitir(contexto, agora, {
      tipo: "matricula.criada",
      payload: {
        matriculaId: registro.id,
        usuarioId: contexto.usuarioId,
        cursoId: curso.id,
        jornadaId: curso.jornadaId,
      },
    });
    return registro;
  };
  const certificar = (
    contexto: ContextoAutenticado,
    dados: Dados,
    alvo:
      | Pick<Extract<Certificado, { tipo: "curso" }>, "tipo" | "cursoId">
      | Pick<Extract<Certificado, { tipo: "jornada" }>, "tipo" | "jornadaId">,
    titulo: string,
    pessoa: string,
    agora: Date,
  ): Certificado => {
    const emitidoEm = agora.toISOString();
    const codigoSelo = crypto.randomUUID();
    const id = certificadoIdSchema.parse(crypto.randomUUID());
    const certificado = { ...alvo, id, codigoSelo, emitidoEm };
    dados.certificados.unshift(certificado);
    selos.set(codigoSelo, {
      codigoSelo,
      titulo,
      tipo: alvo.tipo,
      pessoa,
      emitidoEm,
    });
    emitir(contexto, agora, {
      tipo: "certificado.emitido",
      payload: { usuarioId: contexto.usuarioId, certificadoId: id },
    });
    return certificado;
  };
  const registrarAcao = async (
    contexto: ContextoAutenticado,
    id: AulaId,
    acao: Acao,
  ) => {
    const { aula, curso, jornada, ordemAula } = localizarAula(contexto, id);
    if (aula.tipo !== acao.tipo) throw conflito();
    const limite =
      aula.tipo === "video"
        ? (await integracao.configuracao(contexto)).limiteConclusaoVideo
        : padroesConfiguracao.limiteConclusaoVideo.valor;
    const dados = dadosDe(contexto);
    const agora = new Date();
    const anterior = dados.aulas.get(id);
    const trechos =
      aula.tipo === "video" && acao.tipo === "video"
        ? juntar(
            [...(anterior?.trechos ?? []), ...acao.trechos],
            aula.duracaoSegundos,
          )
        : [];
    const posicao =
      aula.tipo === "video" && acao.tipo === "video"
        ? Math.min(acao.posicaoSegundos, aula.duracaoSegundos)
        : 0;
    const concluiu =
      aula.tipo !== "video" || somar(trechos) / aula.duracaoSegundos >= limite;
    const concluirCurso =
      concluiu &&
      dados.matriculas.get(curso.id)?.concluidaEm == null &&
      curso.aulas.every(
        (item) =>
          item.id === id || dados.aulas.get(item.id)?.concluidaEm != null,
      );
    const pessoa = concluirCurso ? integracao.nome(contexto) : null;
    const matricula = matricular(contexto, dados, curso, agora);
    const payload = {
      usuarioId: contexto.usuarioId,
      matriculaId: matricula.id,
      aulaId: id,
      cursoId: curso.id,
      jornadaId: jornada.id,
      ordemAula,
    };
    const atual: AulaGravada = {
      iniciadaEm: anterior?.iniciadaEm ?? agora,
      concluidaEm: anterior?.concluidaEm ?? (concluiu ? agora : null),
      atualizadaEm: agora,
      posicao,
      trechos,
    };
    dados.aulas.set(id, atual);
    if (anterior === undefined)
      emitir(contexto, agora, { tipo: "aula.iniciada", payload });
    if (anterior?.concluidaEm == null && concluiu)
      emitir(contexto, agora, { tipo: "aula.concluida", payload });
    const certificadosEmitidos: Certificado[] = [];
    if (pessoa !== null) {
      matricula.concluidaEm = agora;
      emitir(contexto, agora, {
        tipo: "curso.concluido",
        payload: {
          usuarioId: contexto.usuarioId,
          matriculaId: matricula.id,
          cursoId: curso.id,
          jornadaId: jornada.id,
        },
      });
      certificadosEmitidos.push(
        certificar(
          contexto,
          dados,
          { tipo: "curso", cursoId: curso.id },
          curso.titulo,
          pessoa,
          agora,
        ),
      );
      if (
        !dados.certificados.some(
          (c) => c.tipo === "jornada" && c.jornadaId === jornada.id,
        ) &&
        jornada.cursos.every(
          ({ id }) => dados.matriculas.get(id)?.concluidaEm != null,
        )
      ) {
        emitir(contexto, agora, {
          tipo: "trilha.concluida",
          payload: { usuarioId: contexto.usuarioId, jornadaId: jornada.id },
        });
        certificadosEmitidos.push(
          certificar(
            contexto,
            dados,
            { tipo: "jornada", jornadaId: jornada.id },
            jornada.titulo,
            pessoa,
            agora,
          ),
        );
      }
    }
    return {
      progresso: projetarAula(aula, atual, limite),
      certificadosEmitidos,
    };
  };
  return {
    matricular: async (contexto: ContextoAutenticado, id: CursoId) => {
      const curso = localizarCurso(contexto, id);
      const { limiteConclusaoVideo: limite } =
        await integracao.configuracao(contexto);
      const dados = dadosDe(contexto);
      matricular(contexto, dados, curso, new Date());
      return projetarCurso(dados, curso, limite);
    },
    doCurso: async (contexto: ContextoAutenticado, cursoId: CursoId) => {
      const curso = localizarCurso(contexto, cursoId);
      return projetarCurso(
        dadosDe(contexto),
        curso,
        (await integracao.configuracao(contexto)).limiteConclusaoVideo,
      );
    },
    daAula: async (contexto: ContextoAutenticado, id: AulaId) => {
      const { aula } = localizarAula(contexto, id);
      return projetarAula(
        aula,
        dadosDe(contexto).aulas.get(id),
        aula.tipo === "video"
          ? (await integracao.configuracao(contexto)).limiteConclusaoVideo
          : padroesConfiguracao.limiteConclusaoVideo.valor,
      );
    },
    concluirAulaTexto: (contexto: ContextoAutenticado, id: AulaId) =>
      registrarAcao(contexto, id, { tipo: "texto" }),
    registrarAvancoVideo: (
      contexto: ContextoAutenticado,
      id: AulaId,
      posicaoSegundos: number,
      trechos: readonly TrechoAssistido[],
    ) =>
      registrarAcao(contexto, id, { tipo: "video", posicaoSegundos, trechos }),
    enviarReflexao: async (
      contexto: ContextoAutenticado,
      id: AulaId,
      texto: string,
    ): Promise<Reflexao> => {
      const { aula, curso, jornada } = localizarAula(contexto, id);
      if (aula.pergunta === null) throw conflito();
      const agora = new Date();
      const textoMascarado = integracao.mascarar(contexto, texto);
      const consentiu = await integracao.consentiuTemasReflexao(contexto);
      const reflexao = {
        id: reflexaoIdSchema.parse(crypto.randomUUID()),
        aulaId: id,
        cursoId: curso.id,
        pergunta: aula.pergunta,
        texto: textoMascarado,
        enviadaEm: agora.toISOString(),
      };
      dadosDe(contexto).reflexoes.unshift(reflexao);
      emitir(contexto, agora, {
        tipo: "reflexao.enviada",
        payload: {
          reflexaoId: reflexao.id,
          usuarioId: contexto.usuarioId,
          aulaId: id,
          cursoId: curso.id,
          jornadaId: jornada.id,
          tema: consentiu ? classificarTemaReflexao(textoMascarado) : null,
        },
      });
      return reflexao;
    },
    definirMetaSemanal: (contexto: ContextoAutenticado, meta: number) => {
      const dados = dadosDe(contexto);
      dados.meta = meta;
      return projetarMeta(dados, new Date(), meta);
    },
    lerCertificados: (contexto: ContextoAutenticado) => ({
      certificados: [...dadosDe(contexto).certificados],
    }),
    selo: (codigoSelo: string) => {
      const selo = selos.get(codigoSelo);
      if (selo === undefined) throw naoEncontrado();
      return selo;
    },
    meu: async (contexto: ContextoAutenticado) => {
      const { limiteConclusaoVideo: limite, metaSemanalPadrao } =
        await integracao.configuracao(contexto);
      const dados = dadosDe(contexto);
      const jornadas = integracao.catalogo(contexto);
      const cursos = jornadas.flatMap((jornada) => {
        return jornada.cursos
          .filter((c) => dados.matriculas.has(c.id))
          .map((c) => projetarCurso(dados, c, limite));
      });
      const segundos = jornadas
        .flatMap((j) => j.cursos.flatMap((c) => c.aulas))
        .reduce((total, aula) => {
          const registro = dados.aulas.get(aula.id);
          if (registro === undefined) return total;
          return (
            total +
            (aula.tipo === "video"
              ? somar(registro.trechos)
              : registro.concluidaEm === null
                ? 0
                : aula.duracaoMinutos * 60)
          );
        }, 0);
      return {
        cursos,
        certificados: [...dados.certificados],
        reflexoes: [...dados.reflexoes],
        metaSemanal: projetarMeta(dados, new Date(), metaSemanalPadrao),
        totais: {
          aulasConcluidas: [...dados.aulas.values()].filter(
            (aula) => aula.concluidaEm !== null,
          ).length,
          cursosConcluidos: [...dados.matriculas.values()].filter(
            (matricula) => matricula.concluidaEm !== null,
          ).length,
          minutosEstudados: Math.floor(segundos / 60),
        },
      };
    },
    consumirPresenca: async (
      contexto: ContextoAutenticado,
      evento: Extract<EventoDominio, { tipo: "presenca.registrada" }>,
    ) => {
      if (recebimentos.has(evento.id)) return;
      await registrarAcao(contexto, evento.payload.aulaId, { tipo: "ao_vivo" });
      recebimentos.add(evento.id);
    },
    lerEventos: () => [...saida],
  };
};

export const criarRotasProgressoMock = (
  { autenticada, publica }: ReturnType<typeof criarDefinidores>,
  estado: ReturnType<typeof criarEstadoProgressoMock>,
) => {
  const aluno = <T extends RotaImplementavel<"autenticado">>(rota: T) =>
    autenticada(rota).use(({ context, errors, next }) => {
      if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
      return next();
    });
  const p = contrato.progresso;
  return {
    matricular: aluno(p.matricular).handler(({ input, context }) =>
      estado.matricular(context, input.cursoId),
    ),
    meu: aluno(p.meu).handler(({ context }) => estado.meu(context)),
    doCurso: aluno(p.doCurso).handler(({ input, context }) =>
      estado.doCurso(context, input.cursoId),
    ),
    daAula: aluno(p.daAula).handler(({ input, context }) =>
      estado.daAula(context, input.aulaId),
    ),
    concluirAulaTexto: aluno(p.concluirAulaTexto).handler(
      ({ input, context }) => estado.concluirAulaTexto(context, input.aulaId),
    ),
    registrarAvancoVideo: aluno(p.registrarAvancoVideo).handler(
      ({ input, context }) =>
        estado.registrarAvancoVideo(
          context,
          input.aulaId,
          input.posicaoSegundos,
          input.trechos,
        ),
    ),
    enviarReflexao: aluno(p.enviarReflexao).handler(({ input, context }) =>
      estado.enviarReflexao(context, input.aulaId, input.texto),
    ),
    definirMetaSemanal: aluno(p.definirMetaSemanal).handler(
      ({ input, context }) =>
        estado.definirMetaSemanal(context, input.aulasPorSemana),
    ),
    lerCertificados: aluno(p.lerCertificados).handler(({ context }) =>
      estado.lerCertificados(context),
    ),
    selo: publica(p.selo).handler(({ input }) => estado.selo(input.codigoSelo)),
  };
};
