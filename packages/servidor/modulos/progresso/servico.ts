import {
  certificadoIdSchema,
  classificarTemaReflexao,
  matriculaIdSchema,
  nomeCertificadoSchema,
  padroesConfiguracao,
  reflexaoIdSchema,
  type AtuacaoPresencaProgresso,
  type AulaId,
  type Certificado,
  type ContextoAutenticado,
  type CursoId,
  type EventoDominio,
  type MetaSemanal,
  type MeuProgresso,
  type ProgressoAula,
  type ProgressoCurso,
  type ResultadoAcaoProgresso,
  type SeloPublico,
  type TrechoAssistido,
} from "@mind/contrato";
import { eq } from "drizzle-orm";
import { Clock, Effect } from "effect";

import {
  ServicoBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { selosPublicos } from "./banco";
import type {
  ConclusaoBanco,
  MatriculaBanco,
  ProgressoAulaBanco,
} from "./banco";
import {
  ConclusaoDeAulaSemData,
  ConflitoProgresso,
  FalhaDependenciaProgresso,
  ProgressoNaoEncontrado,
  type AulaNoProgresso,
  type CursoNoProgresso,
  type DependenciasPresencaProgresso,
  type DependenciasProgresso,
  type JornadaNoProgresso,
} from "./dependencias";
import {
  consolidarTrechos,
  segundosAssistidos,
  transitarAula,
  transitarMatricula,
} from "./maquinas";
import { repositorioProgresso } from "./repositorio";

type Repositorio = ReturnType<typeof repositorioProgresso>;
type AcaoAula =
  | { readonly tipo: "texto" | "ao_vivo" }
  | {
      readonly tipo: "video";
      readonly posicaoSegundos: number;
      readonly trechos: readonly TrechoAssistido[];
    };

type PortasConclusao = {
  readonly nomeParaSelo: () => ReturnType<
    DependenciasProgresso["nomeParaSelo"]
  >;
  readonly jornada: (
    id: JornadaNoProgresso["id"],
  ) => ReturnType<DependenciasProgresso["jornada"]>;
};

const AGORA = Clock.currentTimeMillis.pipe(Effect.map((ms) => new Date(ms)));
const LIMITE_PADRAO_VIDEO = padroesConfiguracao.limiteConclusaoVideo.valor;
const UM_DIA_MS = 86_400_000;
const anteciparPrazo = <A, E, R>(efeito: Effect.Effect<A, E, R>) =>
  efeito.pipe(Effect.timeout("5 seconds"));

const projetarAula = (
  aula: AulaNoProgresso,
  registro: ProgressoAulaBanco | undefined,
  limite: number,
): ProgressoAula => {
  const situacao = registro === undefined ? "nao_iniciada" : registro.situacao;
  switch (aula.tipo) {
    case "video":
      return {
        tipo: "video",
        aulaId: aula.id,
        situacao,
        posicaoSegundos:
          registro === undefined ? 0 : registro.posicaoAtualSegundos,
        fracaoAssistida:
          registro === undefined
            ? 0
            : segundosAssistidos(
                consolidarTrechos(
                  registro.trechosAssistidos,
                  [],
                  aula.duracaoSegundos,
                ),
              ) / aula.duracaoSegundos,
        fracaoParaConcluir: limite,
      };
    case "texto":
      return { tipo: "texto", aulaId: aula.id, situacao };
    case "ao_vivo":
      return { tipo: "ao_vivo", aulaId: aula.id, situacao };
  }
};

const projetarCurso = (
  curso: CursoNoProgresso,
  matricula: MatriculaBanco | undefined,
  registros: readonly ProgressoAulaBanco[],
  limite: number,
): ProgressoCurso => {
  const porId = new Map(
    registros.map((registro) => [registro.aulaId, registro]),
  );
  const aulas = curso.aulas.map((aula) =>
    projetarAula(aula, porId.get(aula.id), limite),
  );
  const ultima = registros.reduce<number | null>(
    (atual, registro) => {
      const ms = registro.atualizadaEm.getTime();
      return atual === null ? ms : Math.max(atual, ms);
    },
    matricula === undefined ? null : matricula.criadaEm.getTime(),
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
    aulasConcluidas: aulas.filter(({ situacao }) => situacao === "concluida")
      .length,
    totalAulas: aulas.length,
    ultimaAtividadeEm: ultima === null ? null : new Date(ultima).toISOString(),
  };
};

const projetarSemana = (
  agora: Date,
  meta: Pick<MetaSemanal, "aulasPorSemana" | "origem">,
  conclusoes: readonly ConclusaoBanco[],
): MetaSemanal => {
  const meiaNoite = Date.UTC(
    agora.getUTCFullYear(),
    agora.getUTCMonth(),
    agora.getUTCDate(),
  );
  const segunda = meiaNoite - ((agora.getUTCDay() + 6) % 7) * UM_DIA_MS;
  const dias = Array.from({ length: 7 }, (_, indice) => {
    const inicio = segunda + indice * UM_DIA_MS;
    return {
      data: new Date(inicio).toISOString().slice(0, 10),
      aulasConcluidas: conclusoes.filter(({ tipo, concluidaEm }) => {
        const instante = concluidaEm.getTime();
        return (
          tipo === "aula" && instante >= inicio && instante < inicio + UM_DIA_MS
        );
      }).length,
    };
  });
  return {
    ...meta,
    semana: {
      inicio: new Date(segunda).toISOString().slice(0, 10),
      dias,
      aulasConcluidas: dias.reduce(
        (total, dia) => total + dia.aulasConcluidas,
        0,
      ),
    },
  };
};

const matricularSeNecessario = (
  repositorio: Repositorio,
  curso: CursoNoProgresso,
  existente: MatriculaBanco | undefined,
  agora: Date,
) =>
  Effect.gen(function* () {
    if (existente !== undefined) return existente;
    const situacao = transitarMatricula("nao_matriculada", {
      type: "MATRICULAR",
    });
    if (situacao !== "ativa") {
      return yield* Effect.die(
        new Error("Transição de matrícula não produziu matrícula ativa"),
      );
    }
    const matricula: MatriculaBanco = {
      ...repositorio.titular,
      id: matriculaIdSchema.parse(crypto.randomUUID()),
      cursoId: curso.id,
      jornadaId: curso.jornadaId,
      criadaEm: agora,
      concluidaEm: null,
      situacao,
    };
    yield* repositorio.inserirMatricula(matricula);
    yield* repositorio.emitir(agora, {
      tipo: "matricula.criada",
      payload: {
        matriculaId: matricula.id,
        usuarioId: matricula.usuarioId,
        cursoId: curso.id,
        jornadaId: curso.jornadaId,
      },
    });
    return matricula;
  });

type CertificadoAlvo =
  | Pick<Extract<Certificado, { tipo: "curso" }>, "tipo" | "cursoId">
  | Pick<Extract<Certificado, { tipo: "jornada" }>, "tipo" | "jornadaId">;

const emitirCertificado = (
  repositorio: Repositorio,
  alvo: CertificadoAlvo,
  titulo: string,
  pessoa: string,
  agora: Date,
) =>
  Effect.gen(function* () {
    const id = certificadoIdSchema.parse(crypto.randomUUID());
    const codigoSelo = crypto.randomUUID();
    yield* repositorio.emitirCertificado(
      { ...repositorio.titular, id, codigoSelo, alvo, emitidoEm: agora },
      {
        ...repositorio.titular,
        codigoSelo,
        tipo: alvo.tipo,
        titulo,
        pessoa,
        emitidoEm: agora,
      },
    );
    yield* repositorio.emitir(agora, {
      tipo: "certificado.emitido",
      payload: { usuarioId: repositorio.titular.usuarioId, certificadoId: id },
    });
    return {
      ...alvo,
      id,
      codigoSelo,
      emitidoEm: agora.toISOString(),
    } satisfies Certificado;
  });

export const criarServicoProgresso = (dependencias: DependenciasProgresso) => {
  const lerConfiguracao = (contexto: ContextoAutenticado) =>
    anteciparPrazo(dependencias.configuracao(contexto));
  const limiteVideo = (contexto: ContextoAutenticado) =>
    lerConfiguracao(contexto).pipe(
      Effect.map(({ limiteConclusaoVideo }) => limiteConclusaoVideo),
    );
  const executar = <A, E, R>(
    contexto: ContextoAutenticado,
    corpo: (
      repositorio: Repositorio,
      tx: TransacaoComContexto,
    ) => Effect.Effect<A, E, R>,
  ) =>
    Effect.gen(function* () {
      const banco = yield* ServicoBanco;
      return yield* banco.executar(contexto, (tx) =>
        corpo(repositorioProgresso(tx, contexto), tx),
      );
    });

  const acharAula = (curso: CursoNoProgresso, aulaId: AulaId) =>
    Effect.gen(function* () {
      const indice = curso.aulas.findIndex(({ id }) => id === aulaId);
      const aula = curso.aulas[indice];
      if (aula === undefined) {
        return yield* new ProgressoNaoEncontrado({ recurso: "aula publicada" });
      }
      return { aula, ordemAula: indice + 1 };
    });

  const concluirCursoEJornada = (
    portas: PortasConclusao,
    repo: Repositorio,
    turma: readonly MatriculaBanco[],
    matricula: MatriculaBanco,
    curso: CursoNoProgresso,
    concluidas: ReadonlySet<AulaId>,
    agora: Date,
  ) =>
    Effect.gen(function* () {
      if (
        matricula.situacao === "concluida" ||
        !curso.aulas.every(({ id }) => concluidas.has(id))
      ) {
        return [];
      }
      if (
        transitarMatricula(matricula.situacao, { type: "CONCLUIR" }) !==
        "concluida"
      ) {
        return yield* Effect.die(
          new Error("Transição de conclusão não concluiu matrícula"),
        );
      }
      yield* repo.concluirMatricula(matricula, agora);
      const { usuarioId } = repo.titular;
      yield* repo.inserirConclusao({
        ...repo.titular,
        id: crypto.randomUUID(),
        tipo: "curso",
        alvoId: curso.id,
        concluidaEm: agora,
      });
      yield* repo.emitir(agora, {
        tipo: "curso.concluido",
        payload: {
          matriculaId: matricula.id,
          usuarioId,
          cursoId: curso.id,
          jornadaId: curso.jornadaId,
        },
      });
      const pessoa = yield* anteciparPrazo(portas.nomeParaSelo());
      const resultado = [
        yield* emitirCertificado(
          repo,
          { tipo: "curso", cursoId: curso.id },
          curso.titulo,
          pessoa,
          agora,
        ),
      ];
      const jornada = yield* anteciparPrazo(portas.jornada(curso.jornadaId));
      const cursosConcluidos = new Set(
        turma
          .filter(({ situacao }) => situacao === "concluida")
          .map(({ cursoId }) => cursoId),
      );
      cursosConcluidos.add(curso.id);
      if (jornada.cursos.every((id) => cursosConcluidos.has(id))) {
        const anteriores = yield* repo.listarConclusoes();
        if (
          !anteriores.some(
            ({ tipo, alvoId }) => tipo === "jornada" && alvoId === jornada.id,
          )
        ) {
          yield* repo.inserirConclusao({
            ...repo.titular,
            id: crypto.randomUUID(),
            tipo: "jornada",
            alvoId: jornada.id,
            concluidaEm: agora,
          });
          yield* repo.emitir(agora, {
            tipo: "trilha.concluida",
            payload: { usuarioId, jornadaId: jornada.id },
          });
          resultado.push(
            yield* emitirCertificado(
              repo,
              { tipo: "jornada", jornadaId: jornada.id },
              jornada.titulo,
              pessoa,
              agora,
            ),
          );
        }
      }
      return resultado;
    });

  const conferirAcao = (
    curso: CursoNoProgresso,
    aulaId: AulaId,
    acao: AcaoAula,
  ) =>
    Effect.gen(function* () {
      const { aula, ordemAula } = yield* acharAula(curso, aulaId);
      if (aula.tipo !== acao.tipo) {
        return yield* new ConflitoProgresso({
          motivo: "A ação não corresponde ao tipo da aula publicada",
        });
      }
      return { curso, aula, ordemAula };
    });

  const gravarAcao = (
    portas: PortasConclusao,
    repo: Repositorio,
    {
      curso,
      aula,
      ordemAula,
      limite,
    }: Effect.Success<ReturnType<typeof conferirAcao>> & {
      readonly limite: number;
    },
    acao: AcaoAula,
  ) =>
    Effect.gen(function* () {
      yield* repo.serializarComandos();
      const agora = yield* AGORA;
      const todasMatriculas = yield* repo.listarMatriculas();
      const todasAulas = yield* repo.listarAulas();
      const matricula = yield* matricularSeNecessario(
        repo,
        curso,
        todasMatriculas.find((item) => item.cursoId === curso.id),
        agora,
      );
      const anterior = todasAulas.find((item) => item.aulaId === aula.id);
      const trechos =
        aula.tipo === "video" && acao.tipo === "video"
          ? consolidarTrechos(
              anterior === undefined ? [] : anterior.trechosAssistidos,
              acao.trechos,
              aula.duracaoSegundos,
            )
          : [];
      const assistido = segundosAssistidos(trechos);
      const posicao =
        aula.tipo === "video" && acao.tipo === "video"
          ? Math.min(acao.posicaoSegundos, aula.duracaoSegundos)
          : 0;
      const situacaoAnterior =
        anterior === undefined ? "nao_iniciada" : anterior.situacao;
      const situacao = transitarAula(
        situacaoAnterior,
        aula.tipo === "video"
          ? {
              type: "AVANCAR",
              fracao: assistido / aula.duracaoSegundos,
              limite,
            }
          : { type: "CONCLUIR" },
      );
      if (situacao === "nao_iniciada") {
        return yield* Effect.die(
          new Error("Transição de aula não iniciou a aula"),
        );
      }
      let concluidaEm: Date | null = null;
      if (situacao === "concluida") {
        if (anterior !== undefined && anterior.situacao === "concluida") {
          if (anterior.concluidaEm === null) {
            return yield* new ConclusaoDeAulaSemData({ aulaId: aula.id });
          }
          concluidaEm = anterior.concluidaEm;
        } else {
          concluidaEm = agora;
        }
      }
      const registro: ProgressoAulaBanco = {
        ...repo.titular,
        id: anterior === undefined ? crypto.randomUUID() : anterior.id,
        matriculaId: matricula.id,
        aulaId: aula.id,
        cursoId: curso.id,
        situacao,
        posicaoAtualSegundos: posicao,
        tempoAssistidoSegundos: assistido,
        trechosAssistidos: trechos,
        duracaoTotalSegundos:
          aula.tipo === "video" ? aula.duracaoSegundos : null,
        iniciadaEm: anterior === undefined ? agora : anterior.iniciadaEm,
        concluidaEm,
        atualizadaEm: agora,
      };
      yield* repo.gravarAvanco(registro);
      const payload = {
        matriculaId: matricula.id,
        usuarioId: repo.titular.usuarioId,
        aulaId: aula.id,
        cursoId: curso.id,
        jornadaId: curso.jornadaId,
        ordemAula,
      };
      if (anterior === undefined)
        yield* repo.emitir(agora, { tipo: "aula.iniciada", payload });
      const concluiuAgora =
        situacao === "concluida" && situacaoAnterior !== "concluida";
      if (concluiuAgora) {
        yield* repo.inserirConclusao({
          ...repo.titular,
          id: crypto.randomUUID(),
          tipo: "aula",
          alvoId: aula.id,
          concluidaEm: agora,
        });
        yield* repo.emitir(agora, { tipo: "aula.concluida", payload });
      }
      const aulasConcluidas = new Set(
        todasAulas
          .filter((a) => a.situacao === "concluida")
          .map((a) => a.aulaId),
      );
      if (situacao === "concluida") aulasConcluidas.add(aula.id);
      const certificadosEmitidos =
        situacao === "concluida"
          ? yield* concluirCursoEJornada(
              portas,
              repo,
              todasMatriculas,
              matricula,
              curso,
              aulasConcluidas,
              agora,
            )
          : [];
      return {
        progresso: projetarAula(aula, registro, limite),
        certificadosEmitidos,
      } satisfies ResultadoAcaoProgresso;
    });

  const registrarAcao = (
    contexto: ContextoAutenticado,
    aulaId: AulaId,
    acao: AcaoAula,
  ) =>
    Effect.gen(function* () {
      const origem = yield* anteciparPrazo(dependencias.aula(contexto, aulaId));
      const curso = yield* anteciparPrazo(
        dependencias.curso(contexto, origem.cursoId),
      );
      const entrada = yield* conferirAcao(curso, aulaId, acao);
      const limite =
        entrada.aula.tipo === "video"
          ? yield* limiteVideo(contexto)
          : LIMITE_PADRAO_VIDEO;
      const portas: PortasConclusao = {
        nomeParaSelo: () => dependencias.nomeParaSelo(contexto),
        jornada: (id) => dependencias.jornada(contexto, id),
      };
      return yield* executar(contexto, (repo) =>
        gravarAcao(portas, repo, { ...entrada, limite }, acao),
      );
    });

  return {
    matricular: (contexto: ContextoAutenticado, cursoId: CursoId) =>
      Effect.gen(function* () {
        const curso = yield* anteciparPrazo(
          dependencias.curso(contexto, cursoId),
        );
        const limite = yield* limiteVideo(contexto);
        return yield* executar(contexto, (repo) =>
          Effect.gen(function* () {
            yield* repo.serializarComandos();
            const agora = yield* AGORA;
            const registros = yield* repo.listarMatriculas();
            const matricula = yield* matricularSeNecessario(
              repo,
              curso,
              registros.find((item) => item.cursoId === curso.id),
              agora,
            );
            const aulas = yield* repo.listarAulas();
            return projetarCurso(
              curso,
              matricula,
              aulas.filter((aula) => aula.cursoId === curso.id),
              limite,
            );
          }),
        );
      }),
    registrarAvancoVideo: (
      contexto: ContextoAutenticado,
      aulaId: AulaId,
      posicaoSegundos: number,
      trechos: readonly TrechoAssistido[],
    ) =>
      registrarAcao(contexto, aulaId, {
        tipo: "video",
        posicaoSegundos,
        trechos,
      }),
    concluirAulaTexto: (contexto: ContextoAutenticado, aulaId: AulaId) =>
      registrarAcao(contexto, aulaId, { tipo: "texto" }),
    consumirPresenca: (
      transacao: TransacaoComContexto,
      evento: Extract<EventoDominio, { tipo: "presenca.registrada" }>,
      dependenciasPresenca: DependenciasPresencaProgresso,
    ) =>
      Effect.gen(function* () {
        const atuacao: AtuacaoPresencaProgresso = {
          ator: { servico: "eventos-ao-vivo", recebimentoId: evento.id },
          alvo: {
            empresaId: evento.empresa,
            usuarioId: evento.payload.usuarioId,
          },
        };
        const vinculoAtivo = yield* anteciparPrazo(
          dependenciasPresenca.verificarVinculoAtivo(atuacao),
        );
        if (!vinculoAtivo) {
          return yield* new ProgressoNaoEncontrado({
            recurso: "titular da presença",
          });
        }
        const curso = yield* anteciparPrazo(
          dependenciasPresenca.cursoPublicado(atuacao, evento.payload.cursoId),
        );
        if (
          curso.id !== evento.payload.cursoId ||
          curso.jornadaId !== evento.payload.jornadaId
        ) {
          return yield* new ProgressoNaoEncontrado({
            recurso: "curso publicado da presença",
          });
        }
        const acao = { tipo: "ao_vivo" } satisfies AcaoAula;
        const entrada = yield* conferirAcao(curso, evento.payload.aulaId, acao);
        const portas: PortasConclusao = {
          nomeParaSelo: () =>
            Effect.gen(function* () {
              const resposta = nomeCertificadoSchema.safeParse(
                yield* dependenciasPresenca.nomeParaSelo(atuacao),
              );
              if (!resposta.success)
                return yield* new FalhaDependenciaProgresso({
                  operacao: "nome do certificado",
                  causa: resposta.error,
                });
              if (resposta.data.situacao === "sem_vinculo")
                return yield* new ProgressoNaoEncontrado({
                  recurso: "titular do certificado",
                });
              return resposta.data.nome;
            }),
          jornada: (id) => dependenciasPresenca.jornadaPublicada(atuacao, id),
        };
        yield* gravarAcao(
          portas,
          repositorioProgresso(transacao, atuacao.alvo),
          { ...entrada, limite: LIMITE_PADRAO_VIDEO },
          acao,
        );
      }),
    enviarReflexao: (
      contexto: ContextoAutenticado,
      aulaId: AulaId,
      texto: string,
    ) =>
      Effect.gen(function* () {
        const aula = yield* anteciparPrazo(dependencias.aula(contexto, aulaId));
        if (aula.perguntaReflexao === null) {
          return yield* new ConflitoProgresso({
            motivo: "A aula publicada não contém pergunta de reflexão",
          });
        }
        const pergunta = aula.perguntaReflexao;
        const textoMascarado = yield* anteciparPrazo(
          dependencias.mascararTexto(contexto, texto),
        );
        const consentiu = yield* anteciparPrazo(
          dependencias.consentiuTemasReflexao(contexto),
        );
        const tema = consentiu ? classificarTemaReflexao(textoMascarado) : null;
        return yield* executar(contexto, (repo) =>
          Effect.gen(function* () {
            const agora = yield* AGORA;
            const id = reflexaoIdSchema.parse(crypto.randomUUID());
            yield* repo.inserirReflexao({
              ...repo.titular,
              id,
              aulaId,
              cursoId: aula.cursoId,
              pergunta,
              textoMascarado,
              enviadaEm: agora,
            });
            yield* repo.emitir(agora, {
              tipo: "reflexao.enviada",
              payload: {
                reflexaoId: id,
                usuarioId: contexto.usuarioId,
                aulaId,
                cursoId: aula.cursoId,
                jornadaId: aula.jornadaId,
                tema,
              },
            });
            return {
              id,
              aulaId,
              cursoId: aula.cursoId,
              pergunta,
              texto: textoMascarado,
              enviadaEm: agora.toISOString(),
            };
          }),
        );
      }),
    definirMetaSemanal: (
      contexto: ContextoAutenticado,
      aulasPorSemana: number,
    ) =>
      executar(contexto, (repo) =>
        Effect.gen(function* () {
          yield* repo.serializarComandos();
          const agora = yield* AGORA;
          yield* repo.gravarMeta({
            ...repo.titular,
            id: crypto.randomUUID(),
            metaAulasPorSemana: aulasPorSemana,
            atualizadaEm: agora,
          });
          const conclusoes = yield* repo.listarConclusoes();
          return projetarSemana(
            agora,
            { aulasPorSemana, origem: "aluno" },
            conclusoes,
          );
        }),
      ),
    selo: (codigoSelo: string) =>
      Effect.gen(function* () {
        const banco = yield* ServicoBanco;
        const [registro] = yield* banco.lerPorCodigoDeSelo(codigoSelo, (db) =>
          db
            .select({
              codigoSelo: selosPublicos.codigoSelo,
              tipo: selosPublicos.tipo,
              titulo: selosPublicos.titulo,
              pessoa: selosPublicos.pessoa,
              emitidoEm: selosPublicos.emitidoEm,
            })
            .from(selosPublicos)
            .where(eq(selosPublicos.codigoSelo, codigoSelo))
            .limit(1),
        );
        if (registro === undefined) {
          return yield* new ProgressoNaoEncontrado({ recurso: "selo" });
        }
        return {
          ...registro,
          emitidoEm: registro.emitidoEm.toISOString(),
        } satisfies SeloPublico;
      }),
    lerCertificados: (contexto: ContextoAutenticado) =>
      executar(contexto, (repo) => repo.listarCertificados()).pipe(
        Effect.map((certificados) => ({ certificados })),
      ),
    doCurso: (contexto: ContextoAutenticado, id: CursoId) =>
      Effect.gen(function* () {
        const curso = yield* anteciparPrazo(dependencias.curso(contexto, id));
        const limite = yield* limiteVideo(contexto);
        return yield* executar(contexto, (repo) =>
          Effect.gen(function* () {
            const matriculas = yield* repo.listarMatriculas();
            const aulas = yield* repo.listarAulas();
            return projetarCurso(
              curso,
              matriculas.find((item) => item.cursoId === id),
              aulas.filter((a) => a.cursoId === id),
              limite,
            );
          }),
        );
      }),
    daAula: (contexto: ContextoAutenticado, id: AulaId) =>
      Effect.gen(function* () {
        const { cursoId } = yield* anteciparPrazo(
          dependencias.aula(contexto, id),
        );
        const curso = yield* anteciparPrazo(
          dependencias.curso(contexto, cursoId),
        );
        const { aula } = yield* acharAula(curso, id);
        const limite =
          aula.tipo === "video"
            ? yield* limiteVideo(contexto)
            : LIMITE_PADRAO_VIDEO;
        return yield* executar(contexto, (repo) =>
          repo.listarAulas().pipe(
            Effect.map((registros) =>
              projetarAula(
                aula,
                registros.find((r) => r.aulaId === id),
                limite,
              ),
            ),
          ),
        );
      }),
    meu: (contexto: ContextoAutenticado) =>
      Effect.gen(function* () {
        const catalogo = yield* anteciparPrazo(dependencias.cursos(contexto));
        const { limiteConclusaoVideo, metaSemanalPadrao } =
          yield* lerConfiguracao(contexto);
        return yield* executar(contexto, (repo) =>
          Effect.gen(function* () {
            const agora = yield* AGORA;
            const matriculas = yield* repo.listarMatriculas();
            const aulas = yield* repo.listarAulas();
            const conclusoes = yield* repo.listarConclusoes();
            const meta = yield* repo.lerMeta();
            const certificados = yield* repo.listarCertificados();
            const reflexoes = yield* repo.listarReflexoes();
            const cursos = catalogo
              .filter((curso) =>
                matriculas.some((registro) => registro.cursoId === curso.id),
              )
              .map((curso) =>
                projetarCurso(
                  curso,
                  matriculas.find((m) => m.cursoId === curso.id),
                  aulas.filter((a) => a.cursoId === curso.id),
                  limiteConclusaoVideo,
                ),
              );
            const segundosEstudados = aulas.reduce((total, registro) => {
              if (registro.duracaoTotalSegundos !== null)
                return total + registro.tempoAssistidoSegundos;
              const aula = catalogo
                .find(({ id }) => id === registro.cursoId)
                ?.aulas.find(({ id }) => id === registro.aulaId);
              return (
                total +
                (aula === undefined || registro.situacao !== "concluida"
                  ? 0
                  : aula.duracaoMinutos * 60)
              );
            }, 0);
            return {
              totais: {
                aulasConcluidas: conclusoes.filter(
                  ({ tipo }) => tipo === "aula",
                ).length,
                cursosConcluidos: conclusoes.filter(
                  ({ tipo }) => tipo === "curso",
                ).length,
                minutosEstudados: Math.floor(segundosEstudados / 60),
              },
              metaSemanal: projetarSemana(
                agora,
                meta === undefined
                  ? { aulasPorSemana: metaSemanalPadrao, origem: "padrao" }
                  : {
                      aulasPorSemana: meta.metaAulasPorSemana,
                      origem: "aluno",
                    },
                conclusoes,
              ),
              cursos,
              conclusoesAulas: cursos.flatMap((curso) =>
                curso.aulas.flatMap(({ aulaId }) => {
                  const registro = aulas.find(
                    (aula) =>
                      aula.cursoId === curso.cursoId && aula.aulaId === aulaId,
                  );
                  if (
                    registro === undefined ||
                    registro.situacao !== "concluida" ||
                    registro.concluidaEm === null
                  )
                    return [];
                  return [
                    { aulaId, concluidaEm: registro.concluidaEm.toISOString() },
                  ];
                }),
              ),
              certificados,
              reflexoes,
            } satisfies MeuProgresso;
          }),
        );
      }),
  };
};
