import {
  leiturasConsumidor,
  aulaIdSchema,
  certificadoIdSchema,
  cursoIdSchema,
  matriculaIdSchema,
  reflexaoIdSchema,
  type AulaId,
  type Certificado,
  type CursoId,
  type EmpresaId,
  type EventoDominio,
  type EventoDominioId,
  type HistoricoIndividualDemonstracao,
  type MatriculaId,
  type MetaSemanal,
  type ProgressoAula,
  type ProgressoCurso,
  type ProgressoDoAluno,
  type Reflexao,
  type SeloPublico,
  type SituacaoAula,
  type TrechoAssistido,
  type UsuarioId,
} from "@mind/contrato";
import { Data, Effect } from "effect";
import type { Cause } from "effect";
import type { OperacaoAbortadaMock } from "./roteador";

import type { AcervoMock } from "./conteudo-dados";
import type { AulaCatalogo, Catalogo, CursoCatalogo } from "./dados/catalogo";
import type { criarDadosCursos } from "./dados/membros-dashboard";
import type { EmpresasMock } from "./empresas";
import { type ConteudoEvento, type SaidaEventos } from "./saida";
import { META_SEMANAL_PADRAO, type UsuarioMock } from "./dados/contas";

interface RegistroAula {
  readonly cursoId: CursoId;
  situacao: SituacaoAula;
  atualizadaEm: Date;
  concluidaEm: Date | null;
  posicaoSegundos: number;
  /** Trechos únicos já assistidos, ordenados e sem sobreposição. */
  trechos: [number, number][];
}

type PessoaMock = Omit<UsuarioMock, "senhaHash">;

interface DadosAluno {
  readonly usuario: PessoaMock;
  readonly matriculas: Map<CursoId, MatriculaMock>;
  readonly aulas: Map<AulaId, RegistroAula>;
  readonly certificados: Certificado[];
  readonly selos: SeloPublico[];
  readonly reflexoes: Reflexao[];
  metaSemanal: number | null;
}

export interface ProjecaoProgressoMock {
  readonly alunos: Map<string, DadosAluno>;
  sequencia: number;
  readonly presencasRecebidas: ReadonlySet<EventoDominioId>;
}

const DIA_MS = 24 * 60 * 60 * 1000;
const chaveAluno = (empresaId: EmpresaId, usuarioId: UsuarioId) =>
  JSON.stringify([empresaId, usuarioId]);

const isoData = (data: Date): string => {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
};

const inicioDaSemana = (agora: Date): Date => {
  const inicio = new Date(agora);
  inicio.setHours(0, 0, 0, 0);
  const deslocamento = (inicio.getDay() + 6) % 7;
  inicio.setDate(inicio.getDate() - deslocamento);
  return inicio;
};

const juntarTrechos = (
  existentes: readonly [number, number][],
  novos: readonly TrechoAssistido[],
  duracao: number,
): [number, number][] => {
  const todos: [number, number][] = [
    ...existentes,
    ...novos.map((trecho): [number, number] => [
      Math.min(trecho.inicioSegundos, duracao),
      Math.min(trecho.fimSegundos, duracao),
    ]),
  ]
    .filter(([inicio, fim]) => fim > inicio)
    .sort((a, b) => a[0] - b[0]);
  const juntos: [number, number][] = [];
  for (const [inicio, fim] of todos) {
    const ultimo = juntos.at(-1);
    if (ultimo !== undefined && inicio <= ultimo[1]) {
      ultimo[1] = Math.max(ultimo[1], fim);
    } else {
      juntos.push([inicio, fim]);
    }
  }
  return juntos;
};

const somaTrechos = (trechos: readonly [number, number][]): number =>
  trechos.reduce((total, [inicio, fim]) => total + (fim - inicio), 0);

export const duracaoDoVideo = (aula: AulaCatalogo): number | null => {
  const videos = aula.publicada.blocos.filter(
    (bloco) => bloco.tipo === "video",
  );
  return videos.length === 0
    ? null
    : videos.reduce((total, video) => total + video.duracaoSegundos, 0);
};

/** O titular não tem projeção de Progresso nesta empresa. */
export class AlunoAusenteMock extends Data.TaggedError("AlunoAusenteMock")<{
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
}> {}

/** A empresa não está no mock de Empresas. */
export class EmpresaAusenteMock extends Data.TaggedError("EmpresaAusenteMock")<{
  readonly empresaId: EmpresaId;
}> {}

/** O catálogo publicado não tem a jornada que o curso cita. */
export class JornadaAusenteMock extends Data.TaggedError("JornadaAusenteMock")<{
  readonly jornadaId: CursoCatalogo["base"]["jornadaId"];
}> {}

/** A aula não tem bloco de reflexão para receber a resposta. */
export class AulaSemReflexaoMock extends Data.TaggedError(
  "AulaSemReflexaoMock",
)<{
  readonly aulaId: AulaId;
}> {}

/** A presença cita um titular, aula ou curso que o Progresso não conhece. */
export class PresencaSemTitularMock extends Data.TaggedError(
  "PresencaSemTitularMock",
)<{
  readonly eventoId: EventoDominioId;
}> {}

class PresencaConcorrenteMock extends Data.TaggedError(
  "PresencaConcorrenteMock",
)<{
  readonly eventoId: EventoDominioId;
}> {}

/** O histórico de demonstração cita algo que o catálogo não tem. */
export class HistoriaDemonstracaoInvalidaMock extends Data.TaggedError(
  "HistoriaDemonstracaoInvalidaMock",
)<{
  readonly motivo: string;
}> {}

type MatriculaMock = {
  readonly id: MatriculaId;
  readonly em: Date;
  readonly concluidaEm: Date | null;
};

/**
 * O estado do Progresso em memória. Cada ação segue a máquina de estados
 * do módulo: a primeira atividade num curso matricula, a primeira numa aula
 * a inicia, e a conclusão emite os certificados. Os eventos vão para a
 * saída na mesma operação que gravou o fato.
 */
export class EstadoProgresso {
  readonly #catalogo: Catalogo;
  readonly #cursosDashboard: ReturnType<typeof criarDadosCursos>;
  readonly #celula: { valor: ProjecaoProgressoMock } = {
    valor: { alunos: new Map(), sequencia: 0, presencasRecebidas: new Set() },
  };
  readonly #saida: SaidaEventos;
  readonly #cursosPublicadosDaJornada: AcervoMock["cursosPublicadosDaJornada"];

  readonly #empresas: EmpresasMock;
  readonly #historicoIndividual: HistoricoIndividualDemonstracao;
  readonly #referencia: Date;

  private constructor(
    catalogo: Catalogo,
    empresas: EmpresasMock,
    saida: SaidaEventos,
    cursosPublicadosDaJornada: AcervoMock["cursosPublicadosDaJornada"],
    cursosDashboard: ReturnType<typeof criarDadosCursos>,
    historicoIndividual: HistoricoIndividualDemonstracao,
    referencia: Date,
  ) {
    this.#historicoIndividual = historicoIndividual;
    this.#referencia = referencia;
    this.#cursosDashboard = cursosDashboard;
    this.#saida = saida;
    this.#catalogo = catalogo;
    this.#empresas = empresas;
    this.#cursosPublicadosDaJornada = cursosPublicadosDaJornada;
  }

  /** O estado com o histórico de cada usuário inicial já hidratado. */
  static criar(
    catalogo: Catalogo,
    empresas: EmpresasMock,
    usuarios: readonly PessoaMock[],
    saida: SaidaEventos,
    cursosPublicadosDaJornada: AcervoMock["cursosPublicadosDaJornada"],
    cursosDashboard: ReturnType<typeof criarDadosCursos>,
    historicoIndividual: HistoricoIndividualDemonstracao,
    referencia: Date,
  ) {
    return Effect.gen(function* () {
      const estado = new EstadoProgresso(
        catalogo,
        empresas,
        saida,
        cursosPublicadosDaJornada,
        cursosDashboard,
        historicoIndividual,
        referencia,
      );
      for (const usuario of usuarios) yield* estado.adicionarUsuario(usuario);
      return estado;
    });
  }

  aplicarPresenca(
    evento: Extract<EventoDominio, { tipo: "presenca.registrada" }>,
    auditarLeitura: (
      recurso:
        | typeof leiturasConsumidor.dadosDaPresenca.recurso
        | typeof leiturasConsumidor.nomeParaCertificado.recurso,
    ) => Effect.Effect<void, Cause.UnknownError | OperacaoAbortadaMock>,
  ) {
    return Effect.gen({ self: this }, function* () {
      if (this.#celula.valor.presencasRecebidas.has(evento.id)) return;
      yield* auditarLeitura(leiturasConsumidor.dadosDaPresenca.recurso);
      const anterior = this.#celula.valor;
      const sequenciaAnterior = anterior.sequencia;
      if (anterior.presencasRecebidas.has(evento.id)) return;
      const { usuarioId, aulaId, cursoId } = evento.payload;
      const aluno = anterior.alunos.get(chaveAluno(evento.empresa, usuarioId));
      const aula = this.#catalogo.aulas.get(aulaId);
      const curso = this.#catalogo.cursos.get(cursoId);
      if (
        aluno === undefined ||
        aluno.usuario.empresaId !== evento.empresa ||
        aula === undefined ||
        aula.cursoId !== cursoId ||
        curso === undefined
      )
        return yield* Effect.fail(
          new PresencaSemTitularMock({ eventoId: evento.id }),
        );
      const presencasRecebidas = new Set(anterior.presencasRecebidas);
      presencasRecebidas.add(evento.id);
      if (aluno.aulas.get(aulaId)?.situacao === "concluida") {
        this.#celula.valor = {
          ...anterior,
          presencasRecebidas,
        };
        return;
      }
      const agora = new Date(evento.ocorridoEm);
      const fatos: ConteudoEvento[] = [];
      const matriculas = new Map(aluno.matriculas);
      let sequencia = anterior.sequencia;
      const existenteMatricula = matriculas.get(cursoId);
      let matricula: MatriculaMock;
      if (existenteMatricula === undefined) {
        sequencia += 1;
        matricula = {
          id: matriculaIdSchema.parse(`matricula-${sequencia}`),
          em: agora,
          concluidaEm: null,
        };
        matriculas.set(cursoId, matricula);
        fatos.push({
          tipo: "matricula.criada",
          payload: this.#vinculo(usuarioId, matricula, curso),
        });
      } else {
        matricula = existenteMatricula;
      }
      const aulas = new Map(aluno.aulas);
      const existente = aulas.get(aulaId);
      if (existente === undefined) {
        fatos.push({
          tipo: "aula.iniciada",
          payload: this.#vinculoAula(usuarioId, matricula, curso, aula),
        });
      }
      const registro: RegistroAula =
        existente === undefined
          ? {
              cursoId,
              situacao: "concluida",
              atualizadaEm: agora,
              concluidaEm: agora,
              posicaoSegundos: 0,
              trechos: [],
            }
          : {
              ...existente,
              situacao: "concluida",
              atualizadaEm: agora,
              concluidaEm: agora,
            };
      const preparado = { ...aluno, matriculas, aulas };
      fatos.push({
        tipo: "aula.concluida",
        payload: {
          ...this.#vinculoAula(usuarioId, matricula, curso, aula),
          tempoAssistidoSegundos: null,
        },
      });
      const resultado = yield* this.#emitirCertificados(
        preparado,
        curso,
        matricula,
        aulaId,
        agora,
        fatos,
        sequencia,
        auditarLeitura(leiturasConsumidor.nomeParaCertificado.recurso).pipe(
          Effect.andThen(() =>
            this.#celula.valor !== anterior ||
            anterior.sequencia !== sequenciaAnterior ||
            anterior.alunos.get(chaveAluno(evento.empresa, usuarioId)) !== aluno
              ? Effect.fail(
                  new PresencaConcorrenteMock({ eventoId: evento.id }),
                )
              : Effect.void,
          ),
        ),
      );
      aulas.set(aulaId, registro);
      if (resultado.concluiu)
        matriculas.set(cursoId, { ...matricula, concluidaEm: agora });
      const alunos = new Map(anterior.alunos);
      alunos.set(chaveAluno(evento.empresa, usuarioId), {
        ...preparado,
        certificados: [...aluno.certificados, ...resultado.certificados],
        selos: [...aluno.selos, ...resultado.selos],
      });
      this.#saida.registrarLote(
        fatos.map((conteudo) => ({ empresa: evento.empresa, agora, conteudo })),
        () => {
          this.#celula.valor = {
            alunos,
            sequencia: resultado.sequencia,
            presencasRecebidas,
          };
        },
      );
    });
  }

  adicionarUsuario(usuario: PessoaMock) {
    return Effect.gen({ self: this }, function* () {
      for (const vinculo of [
        { empresaId: usuario.empresaId, papeis: usuario.papeis },
        ...usuario.vinculosAdicionais,
      ]) {
        if (
          !this.#celula.valor.alunos.has(
            chaveAluno(vinculo.empresaId, usuario.id),
          )
        )
          yield* this.#semear({
            ...usuario,
            empresaId: vinculo.empresaId,
            papeis: vinculo.papeis,
          });
      }
    });
  }

  excluirUsuario(empresaId: EmpresaId, usuarioId: UsuarioId) {
    this.#celula.valor.alunos.delete(chaveAluno(empresaId, usuarioId));
  }

  /**
   * O pacote da empresa, como o mock de Empresas guarda: jornadas inteiras e
   * cursos avulsos. O aluno só enxerga estes cursos.
   */
  cursosDaEmpresa(empresaId: EmpresaId) {
    return Effect.gen({ self: this }, function* () {
      const { pacote } = yield* this.#cadastro(empresaId);
      const cursos: readonly CursoCatalogo[] = [
        ...this.#catalogo.cursos.values(),
      ].filter(
        (curso) =>
          pacote.jornadas.includes(curso.base.jornadaId) ||
          pacote.cursos.includes(curso.base.id),
      );
      return cursos;
    });
  }

  nomeDaEmpresa(empresaId: EmpresaId) {
    return Effect.map(this.#cadastro(empresaId), ({ nome }) => nome);
  }

  aluno(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
  ): Effect.Effect<DadosAluno, AlunoAusenteMock> {
    return Effect.suspend(() => {
      const aluno = this.#celula.valor.alunos.get(
        chaveAluno(empresaId, usuarioId),
      );
      return aluno === undefined
        ? Effect.fail(new AlunoAusenteMock({ empresaId, usuarioId }))
        : Effect.succeed(aluno);
    });
  }

  alunos(): readonly DadosAluno[] {
    return [...this.#celula.valor.alunos.values()];
  }

  selo(codigoSelo: string): SeloPublico | undefined {
    for (const aluno of this.#celula.valor.alunos.values()) {
      const selo = aluno.selos.find((item) => item.codigoSelo === codigoSelo);
      if (selo !== undefined) return selo;
    }
    return undefined;
  }

  progressoAulaSemVideo(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    aulaId: AulaId,
    tipo: "texto" | "ao_vivo",
  ) {
    return Effect.map(this.aluno(empresaId, usuarioId), (aluno) => {
      const registro = aluno.aulas.get(aulaId);
      return {
        tipo,
        aulaId,
        situacao: registro === undefined ? "nao_iniciada" : registro.situacao,
      } satisfies ProgressoAula;
    });
  }

  progressoAula(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    limiteVideo: number,
  ): Effect.Effect<ProgressoAula, AlunoAusenteMock> {
    return Effect.gen({ self: this }, function* () {
      const aluno = yield* this.aluno(empresaId, usuarioId);
      const registro = aluno.aulas.get(aula.resumo.id);
      const situacao: SituacaoAula =
        registro === undefined ? "nao_iniciada" : registro.situacao;
      switch (aula.publicada.tipo) {
        case "texto":
        case "ao_vivo":
          return yield* this.progressoAulaSemVideo(
            empresaId,
            usuarioId,
            aula.resumo.id,
            aula.publicada.tipo,
          );
        case "video": {
          const duracao = duracaoDoVideo(aula);
          const progresso: ProgressoAula = {
            tipo: "video",
            aulaId: aula.resumo.id,
            situacao,
            posicaoSegundos:
              registro === undefined ? 0 : registro.posicaoSegundos,
            fracaoAssistida:
              registro === undefined || duracao === null
                ? 0
                : Math.min(1, somaTrechos(registro.trechos) / duracao),
            fracaoParaConcluir: limiteVideo,
          };
          return progresso;
        }
      }
    });
  }

  progressoCurso(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    curso: CursoCatalogo,
    limiteVideo: number,
  ): Effect.Effect<ProgressoCurso, AlunoAusenteMock> {
    return Effect.gen({ self: this }, function* () {
      const resumo = yield* this.resumoCurso(empresaId, usuarioId, curso);
      const aulas = yield* Effect.forEach(curso.aulas, (aula) =>
        this.progressoAula(empresaId, usuarioId, aula, limiteVideo),
      );
      return { ...resumo, aulas };
    });
  }

  resumoCurso(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    curso: CursoCatalogo,
  ) {
    return Effect.map(this.aluno(empresaId, usuarioId), (aluno) =>
      this.#resumoCurso(aluno, curso),
    );
  }

  #resumoCurso(aluno: DadosAluno, curso: CursoCatalogo) {
    const atividades = curso.aulas.flatMap((aula) => {
      const registro = aluno.aulas.get(aula.resumo.id);
      return registro === undefined ? [] : [registro.atualizadaEm.getTime()];
    });
    const matricula = aluno.matriculas.get(curso.base.id);
    return {
      cursoId: curso.base.id,
      jornadaId: curso.base.jornadaId,
      matricula:
        matricula === undefined
          ? null
          : {
              cursoId: curso.base.id,
              matriculadoEm: matricula.em.toISOString(),
            },
      aulasConcluidas: curso.aulas.filter(
        (aula) => aluno.aulas.get(aula.resumo.id)?.situacao === "concluida",
      ).length,
      totalAulas: curso.aulas.length,
      ultimaAtividadeEm:
        atividades.length === 0
          ? null
          : new Date(Math.max(...atividades)).toISOString(),
    };
  }

  progressoDoAluno(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
  ): Effect.Effect<ProgressoDoAluno | null, EmpresaAusenteMock> {
    return Effect.gen({ self: this }, function* () {
      const aluno = this.#celula.valor.alunos.get(
        chaveAluno(empresaId, usuarioId),
      );
      if (
        aluno === undefined ||
        aluno.usuario.empresaId !== empresaId ||
        !aluno.usuario.papeis.includes("aluno")
      )
        return null;

      const cursos = (yield* this.cursosDaEmpresa(empresaId)).flatMap(
        (curso) => {
          const { cursoId, aulasConcluidas, totalAulas, ultimaAtividadeEm } =
            this.#resumoCurso(aluno, curso);
          const matricula = aluno.matriculas.get(cursoId);
          return matricula === undefined
            ? []
            : [
                {
                  cursoId,
                  matriculadoEm: matricula.em.toISOString(),
                  concluidaEm:
                    matricula.concluidaEm === null
                      ? null
                      : matricula.concluidaEm.toISOString(),
                  aulasConcluidas,
                  totalAulas,
                  ultimaAtividadeEm,
                },
              ];
        },
      );
      return {
        usuarioId,
        cursos,
        aulas: this.#atividadesRecomendacao(aluno),
      };
    });
  }

  atividadesRecomendacao(empresaId: EmpresaId, usuarioId: UsuarioId) {
    return Effect.map(this.aluno(empresaId, usuarioId), (aluno) =>
      this.#atividadesRecomendacao(aluno),
    );
  }

  #atividadesRecomendacao(aluno: DadosAluno) {
    return [...aluno.aulas].map(([aulaId, registro]) => ({
      aulaId,
      cursoId: registro.cursoId,
      situacao: registro.situacao,
      atualizadaEm: registro.atualizadaEm.toISOString(),
      concluidaEm:
        registro.concluidaEm === null
          ? null
          : registro.concluidaEm.toISOString(),
    }));
  }

  paraRecomendacao(empresaId: EmpresaId, usuarioId: UsuarioId) {
    return Effect.map(this.aluno(empresaId, usuarioId), (aluno) => ({
      matriculas: [...aluno.matriculas].map(([cursoId, matricula]) => ({
        cursoId,
        matriculadoEm: matricula.em.toISOString(),
        concluidaEm:
          matricula.concluidaEm === null
            ? null
            : matricula.concluidaEm.toISOString(),
      })),
      aulas: this.#atividadesRecomendacao(aluno),
      aulasComReflexao: [
        ...new Set(aluno.reflexoes.map((reflexao) => reflexao.aulaId)),
      ],
    }));
  }

  /** Matricular de novo não muda nada: a matrícula já existe. */
  matricular(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    curso: CursoCatalogo,
    agora: Date,
  ): Effect.Effect<MatriculaMock, AlunoAusenteMock> {
    return Effect.gen({ self: this }, function* () {
      const aluno = yield* this.aluno(empresaId, usuarioId);
      const existente = aluno.matriculas.get(curso.base.id);
      if (existente !== undefined) return existente;
      const anterior = this.#celula.valor;
      const sequencia = anterior.sequencia + 1;
      const matricula: MatriculaMock = {
        id: matriculaIdSchema.parse(`matricula-${sequencia}`),
        em: agora,
        concluidaEm: null,
      };
      const matriculas = new Map(aluno.matriculas);
      matriculas.set(curso.base.id, matricula);
      const atualizado = { ...aluno, matriculas };
      const alunos = new Map(anterior.alunos);
      alunos.set(chaveAluno(empresaId, usuarioId), atualizado);
      this.#saida.registrarLote(
        [
          {
            empresa: aluno.usuario.empresaId,
            agora,
            conteudo: {
              tipo: "matricula.criada",
              payload: this.#vinculo(aluno.usuario.id, matricula, curso),
            },
          },
        ],
        () => {
          this.#celula.valor = { ...anterior, alunos, sequencia };
        },
      );
      return matricula;
    });
  }

  concluirTexto(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    curso: CursoCatalogo,
    aula: AulaCatalogo,
    agora: Date,
  ) {
    return Effect.gen({ self: this }, function* () {
      const iniciada = yield* this.#iniciar(
        empresaId,
        usuarioId,
        curso,
        aula,
        agora,
      );
      const tempoAssistidoSegundos =
        aula.publicada.tipo === "video" && iniciada.registro.trechos.length > 0
          ? somaTrechos(iniciada.registro.trechos)
          : null;
      return yield* this.#concluir(
        empresaId,
        usuarioId,
        curso,
        iniciada.matricula,
        aula,
        agora,
        tempoAssistidoSegundos,
      );
    });
  }

  registrarVideo(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    curso: CursoCatalogo,
    aula: AulaCatalogo,
    posicaoSegundos: number,
    trechos: readonly TrechoAssistido[],
    agora: Date,
    limiteVideo: number,
  ) {
    return Effect.gen({ self: this }, function* () {
      const { registro, matricula } = yield* this.#iniciar(
        empresaId,
        usuarioId,
        curso,
        aula,
        agora,
      );
      const duracao = duracaoDoVideo(aula);
      if (duracao === null) {
        const nenhum: readonly Certificado[] = [];
        return nenhum;
      }
      registro.trechos = juntarTrechos(registro.trechos, trechos, duracao);
      registro.posicaoSegundos = Math.min(posicaoSegundos, duracao);
      if (somaTrechos(registro.trechos) / duracao >= limiteVideo) {
        return yield* this.#concluir(
          empresaId,
          usuarioId,
          curso,
          matricula,
          aula,
          agora,
          aula.publicada.tipo === "video"
            ? somaTrechos(registro.trechos)
            : null,
        );
      }
      const nenhum: readonly Certificado[] = [];
      return nenhum;
    });
  }

  enviarReflexao(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    texto: string,
    agora: Date,
  ) {
    return Effect.gen({ self: this }, function* () {
      const aluno = yield* this.aluno(empresaId, usuarioId);
      const pergunta = aula.publicada.blocos.find(
        (bloco) => bloco.tipo === "reflita",
      );
      if (pergunta === undefined || pergunta.tipo !== "reflita") {
        return yield* Effect.fail(
          new AulaSemReflexaoMock({ aulaId: aula.resumo.id }),
        );
      }
      this.#celula.valor.sequencia += 1;
      const reflexao: Reflexao = {
        id: reflexaoIdSchema.parse(`reflexao-${this.#celula.valor.sequencia}`),
        aulaId: aula.resumo.id,
        cursoId: aula.cursoId,
        pergunta: pergunta.pergunta,
        texto,
        enviadaEm: agora.toISOString(),
      };
      aluno.reflexoes.push(reflexao);
      this.#emitir(aluno, agora, {
        tipo: "reflexao.enviada",
        payload: {
          usuarioId,
          reflexaoId: reflexao.id,
          aulaId: aula.resumo.id,
          cursoId: aula.cursoId,
        },
      });
      return reflexao;
    });
  }

  metaSemanal(empresaId: EmpresaId, usuarioId: UsuarioId, agora: Date) {
    return Effect.map(this.aluno(empresaId, usuarioId), (aluno) => {
      const inicio = inicioDaSemana(agora);
      const dias = Array.from({ length: 7 }, (_, indice) => {
        const dia = new Date(inicio.getTime() + indice * DIA_MS);
        const chave = isoData(dia);
        const aulasConcluidas = [...aluno.aulas.values()].filter(
          (registro) =>
            registro.concluidaEm !== null &&
            isoData(registro.concluidaEm) === chave,
        ).length;
        return { data: chave, aulasConcluidas };
      });
      const meta: Pick<MetaSemanal, "aulasPorSemana" | "origem"> =
        aluno.metaSemanal === null
          ? { aulasPorSemana: META_SEMANAL_PADRAO, origem: "padrao" }
          : { aulasPorSemana: aluno.metaSemanal, origem: "aluno" };
      return {
        ...meta,
        semana: {
          inicio: isoData(inicio),
          dias,
          aulasConcluidas: dias.reduce(
            (total, dia) => total + dia.aulasConcluidas,
            0,
          ),
        },
      } satisfies MetaSemanal;
    });
  }

  definirMeta(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    aulasPorSemana: number,
  ) {
    return Effect.map(this.aluno(empresaId, usuarioId), (aluno) => {
      aluno.metaSemanal = aulasPorSemana;
    });
  }

  registros(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
  ): Effect.Effect<
    ReadonlyMap<AulaId, Readonly<RegistroAula>>,
    AlunoAusenteMock
  > {
    return Effect.map(this.aluno(empresaId, usuarioId), (aluno) => aluno.aulas);
  }

  #cadastro(empresaId: EmpresaId) {
    return Effect.suspend(() => {
      const empresa = this.#empresas.get(empresaId);
      return empresa === undefined
        ? Effect.fail(new EmpresaAusenteMock({ empresaId }))
        : Effect.succeed(empresa);
    });
  }

  #jornada(jornadaId: CursoCatalogo["base"]["jornadaId"]) {
    return Effect.suspend(() => {
      const jornada = this.#catalogo.jornadas.find(
        (item) => item.id === jornadaId,
      );
      return jornada === undefined
        ? Effect.fail(new JornadaAusenteMock({ jornadaId }))
        : Effect.succeed(jornada);
    });
  }

  /** O vínculo do Progresso que os eventos de matrícula e aula carregam. */
  #vinculo(
    usuarioId: UsuarioId,
    matricula: Pick<MatriculaMock, "id">,
    curso: CursoCatalogo,
  ) {
    return {
      matriculaId: matricula.id,
      usuarioId,
      cursoId: curso.base.id,
      jornadaId: curso.base.jornadaId,
    };
  }

  #vinculoAula(
    usuarioId: UsuarioId,
    matricula: Pick<MatriculaMock, "id">,
    curso: CursoCatalogo,
    aula: AulaCatalogo,
  ) {
    return {
      ...this.#vinculo(usuarioId, matricula, curso),
      aulaId: aula.resumo.id,
      ordemAula: aula.posicaoNoCurso + 1,
    };
  }

  #emitir(aluno: DadosAluno, agora: Date, conteudo: ConteudoEvento): void {
    this.#saida.registrar(aluno.usuario.empresaId, agora, conteudo);
  }

  /** A primeira atividade numa aula matricula no curso e inicia a aula. */
  #iniciar(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    curso: CursoCatalogo,
    aula: AulaCatalogo,
    agora: Date,
  ) {
    return Effect.gen({ self: this }, function* () {
      const matricula = yield* this.matricular(
        empresaId,
        usuarioId,
        curso,
        agora,
      );
      const aluno = yield* this.aluno(empresaId, usuarioId);
      const existente = aluno.aulas.get(aula.resumo.id);
      if (existente !== undefined) {
        existente.atualizadaEm = agora;
        return { registro: existente, matricula };
      }
      const registro: RegistroAula = {
        cursoId: curso.base.id,
        situacao: "em_andamento",
        atualizadaEm: agora,
        concluidaEm: null,
        posicaoSegundos: 0,
        trechos: [],
      };
      aluno.aulas.set(aula.resumo.id, registro);
      this.#emitir(aluno, agora, {
        tipo: "aula.iniciada",
        payload: this.#vinculoAula(aluno.usuario.id, matricula, curso, aula),
      });
      return { registro, matricula };
    });
  }

  #concluir(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    curso: CursoCatalogo,
    matricula: MatriculaMock,
    aula: AulaCatalogo,
    agora: Date,
    tempoAssistidoSegundos: number | null,
  ) {
    return Effect.gen({ self: this }, function* () {
      const aluno = yield* this.aluno(empresaId, usuarioId);
      const registro = aluno.aulas.get(aula.resumo.id);
      if (registro === undefined || registro.situacao === "concluida") {
        const nenhum: readonly Certificado[] = [];
        return nenhum;
      }
      const fatos: ConteudoEvento[] = [
        {
          tipo: "aula.concluida",
          payload: {
            ...this.#vinculoAula(aluno.usuario.id, matricula, curso, aula),
            tempoAssistidoSegundos,
          },
        },
      ];
      const { certificados, selos, sequencia, concluiu } =
        yield* this.#emitirCertificados(
          aluno,
          curso,
          matricula,
          aula.resumo.id,
          agora,
          fatos,
          this.#celula.valor.sequencia,
          Effect.void,
        );
      const aulas = new Map(aluno.aulas);
      aulas.set(aula.resumo.id, {
        ...registro,
        situacao: "concluida",
        concluidaEm: agora,
        atualizadaEm: agora,
      });
      const matriculas = new Map(aluno.matriculas);
      if (concluiu) {
        matriculas.set(curso.base.id, { ...matricula, concluidaEm: agora });
      }
      const alunos = new Map(this.#celula.valor.alunos);
      alunos.set(chaveAluno(empresaId, usuarioId), {
        ...aluno,
        aulas,
        matriculas,
        certificados: [...aluno.certificados, ...certificados],
        selos: [...aluno.selos, ...selos],
      });
      const estado = { ...this.#celula.valor, alunos, sequencia };
      this.#saida.registrarLote(
        fatos.map((conteudo) => ({
          empresa: aluno.usuario.empresaId,
          agora,
          conteudo,
        })),
        () => {
          this.#celula.valor = estado;
        },
      );
      return certificados;
    });
  }

  #emitirCertificados(
    aluno: DadosAluno,
    curso: CursoCatalogo,
    matricula: MatriculaMock,
    aulaConcluidaId: AulaId,
    agora: Date,
    fatos: ConteudoEvento[],
    sequenciaInicial: number,
    auditarNome: Effect.Effect<
      void,
      Cause.UnknownError | OperacaoAbortadaMock | PresencaConcorrenteMock
    >,
  ) {
    return Effect.gen({ self: this }, function* () {
      const cursoId = curso.base.id;
      const concluido =
        curso.aulas.length > 0 &&
        curso.aulas.every(
          (aula) =>
            aula.resumo.id === aulaConcluidaId ||
            aluno.aulas.get(aula.resumo.id)?.situacao === "concluida",
        );
      if (matricula.concluidaEm === null && !concluido) {
        const nenhum = {
          certificados: [],
          selos: [],
          sequencia: sequenciaInicial,
          concluiu: false,
        };
        return nenhum;
      }

      const emitidos: Certificado[] = [];
      const selos: SeloPublico[] = [];
      let sequencia = sequenciaInicial;
      const novoCertificadoId = () => {
        sequencia += 1;
        return certificadoIdSchema.parse(`certificado-${sequencia}`);
      };
      const novoSelo = () => {
        sequencia += 1;
        const sufixo = String(sequencia * 7919)
          .padStart(5, "0")
          .slice(-5);
        return `TRL-${agora.getFullYear()}-${sufixo}`;
      };
      const concluiu = matricula.concluidaEm === null;
      if (concluiu) {
        const certificado: Certificado = {
          tipo: "curso",
          id: novoCertificadoId(),
          cursoId,
          emitidoEm: agora.toISOString(),
          codigoSelo: novoSelo(),
        };
        emitidos.push(certificado);
        yield* auditarNome;
        selos.push({
          codigoSelo: certificado.codigoSelo,
          tipo: certificado.tipo,
          titulo: curso.base.titulo,
          pessoa: aluno.usuario.nome,
          emitidoEm: certificado.emitidoEm,
        });
        fatos.push({
          tipo: "curso.concluido",
          payload: this.#vinculo(aluno.usuario.id, matricula, curso),
        });
      }
      const { pacote } = yield* this.#cadastro(aluno.usuario.empresaId);
      const daJornada = this.#cursosPublicadosDaJornada(
        pacote,
        curso.base.jornadaId,
      );
      if (
        daJornada.length > 0 &&
        !aluno.certificados.some(
          (certificado) =>
            certificado.tipo === "jornada" &&
            certificado.jornadaId === curso.base.jornadaId,
        ) &&
        daJornada.every((id) => {
          const inscricao = aluno.matriculas.get(id);
          return (
            (id === cursoId && concluiu) ||
            (inscricao !== undefined && inscricao.concluidaEm !== null)
          );
        })
      ) {
        const certificado: Certificado = {
          tipo: "jornada",
          id: novoCertificadoId(),
          jornadaId: curso.base.jornadaId,
          emitidoEm: agora.toISOString(),
          codigoSelo: novoSelo(),
        };
        emitidos.push(certificado);
        const jornada = yield* this.#jornada(curso.base.jornadaId);
        yield* auditarNome;
        selos.push({
          codigoSelo: certificado.codigoSelo,
          tipo: certificado.tipo,
          titulo: `Jornada ${jornada.nome}`,
          pessoa: aluno.usuario.nome,
          emitidoEm: certificado.emitidoEm,
        });
        fatos.push({
          tipo: "trilha.concluida",
          payload: {
            usuarioId: aluno.usuario.id,
            jornadaId: curso.base.jornadaId,
          },
        });
      }
      for (const certificado of emitidos) {
        fatos.push({
          tipo: "certificado.emitido",
          payload: {
            usuarioId: aluno.usuario.id,
            certificadoId: certificado.id,
          },
        });
      }
      return { certificados: emitidos, selos, sequencia, concluiu };
    });
  }

  /** Matrícula e atividade da coorte usam os mesmos fatos que o dashboard. */
  #semearFatosDashboard(
    aluno: DadosAluno,
    cursoDaHistoria: (
      slug: string,
    ) => Effect.Effect<CursoCatalogo, HistoriaDemonstracaoInvalidaMock>,
    historicoIndividual: boolean,
  ) {
    return Effect.gen({ self: this }, function* () {
      const { id, empresaId } = aluno.usuario;
      const pertence = (fato: { alunoId: string; empresaId: string }) =>
        fato.alunoId === id && fato.empresaId === empresaId;
      const slug = (cursoId: string) => cursoId.replace(/^curso-/, "");
      const semeadas = new Map<
        CursoId,
        { readonly curso: CursoCatalogo; matricula: MatriculaMock }
      >();
      for (const fato of this.#cursosDashboard.matriculas.filter(pertence)) {
        const curso = yield* cursoDaHistoria(slug(fato.cursoId));
        this.#celula.valor.sequencia += 1;
        semeadas.set(curso.base.id, {
          curso,
          matricula: {
            id: matriculaIdSchema.parse(
              `matricula-${this.#celula.valor.sequencia}`,
            ),
            em: new Date(fato.data),
            concluidaEm: null,
          },
        });
      }

      for (const fato of this.#cursosDashboard.inicios.filter(pertence)) {
        aluno.aulas.set(aulaIdSchema.parse(fato.aulaId), {
          cursoId: cursoIdSchema.parse(fato.cursoId),
          situacao: "em_andamento",
          atualizadaEm: new Date(fato.data),
          concluidaEm: null,
          posicaoSegundos: 0,
          trechos: [],
        });
      }
      for (const fato of this.#cursosDashboard.conclusoesAula.filter(
        pertence,
      )) {
        const aula = this.#catalogo.aulas.get(aulaIdSchema.parse(fato.aulaId));
        if (aula === undefined)
          return yield* Effect.fail(
            new HistoriaDemonstracaoInvalidaMock({
              motivo: `História cita aula inexistente: ${fato.aulaId}`,
            }),
          );
        const em = new Date(fato.data);
        const duracao = duracaoDoVideo(aula);
        aluno.aulas.set(aula.resumo.id, {
          cursoId: aula.cursoId,
          situacao: "concluida",
          atualizadaEm: em,
          concluidaEm: em,
          posicaoSegundos:
            duracao === null || historicoIndividual ? 0 : duracao,
          trechos:
            duracao === null || historicoIndividual ? [] : [[0, duracao]],
        });
      }
      for (const fato of this.#cursosDashboard.conclusoesCurso.filter(
        pertence,
      )) {
        const curso = yield* cursoDaHistoria(slug(fato.cursoId));
        const semeada = semeadas.get(curso.base.id);
        if (semeada === undefined)
          return yield* Effect.fail(
            new HistoriaDemonstracaoInvalidaMock({
              motivo: `Conclusão sem matrícula: ${fato.cursoId}`,
            }),
          );
        semeada.matricula = {
          ...semeada.matricula,
          concluidaEm: new Date(fato.data),
        };
      }
      const chave = (tipo: "curso" | "jornada", alvo: string) =>
        encodeURIComponent(
          JSON.stringify([
            "certificado-demonstracao",
            empresaId,
            id,
            tipo,
            alvo,
          ]),
        );
      // O selo aparece para a pessoa e vai no link público, então segue o
      // formato curto dos selos emitidos (TRL-…), derivado da chave para
      // continuar o mesmo a cada vez que o mock sobe. O seed faz a mesma conta
      // (packages/seed/src/certificados.ts), para os selos baterem.
      const seloDemonstracao = (tipo: "curso" | "jornada", alvo: string) => {
        let hash = 0x811c9dc5;
        for (const caractere of chave(tipo, alvo)) {
          hash ^= caractere.charCodeAt(0);
          hash = Math.imul(hash, 0x01000193) >>> 0;
        }
        return `TRL-DEMO-${hash.toString(36).toUpperCase().padStart(7, "0")}`;
      };
      const jornadas = new Set<CursoCatalogo["base"]["jornadaId"]>();
      for (const { curso, matricula } of semeadas.values()) {
        aluno.matriculas.set(curso.base.id, matricula);
        jornadas.add(curso.base.jornadaId);
        if (matricula.concluidaEm === null) continue;
        const certificadoId = certificadoIdSchema.parse(
          chave("curso", curso.base.id),
        );
        const codigoSelo = seloDemonstracao("curso", curso.base.id);
        const emitidoEm = matricula.concluidaEm.toISOString();
        aluno.certificados.push({
          id: certificadoId,
          tipo: "curso",
          cursoId: curso.base.id,
          codigoSelo,
          emitidoEm,
        });
        aluno.selos.push({
          codigoSelo,
          tipo: "curso",
          titulo: curso.base.titulo,
          pessoa: aluno.usuario.nome,
          emitidoEm,
        });
      }
      for (const jornadaId of jornadas) {
        const { pacote } = yield* this.#cadastro(empresaId);
        const conclusoes = this.#cursosPublicadosDaJornada(
          pacote,
          jornadaId,
        ).map((cursoId) => {
          const matricula = aluno.matriculas.get(cursoId);
          return {
            cursoId,
            concluidaEm: matricula === undefined ? null : matricula.concluidaEm,
          };
        });
        const [primeira, ...outras] = conclusoes;
        if (primeira === undefined) continue;
        if (primeira.concluidaEm === null) continue;
        let ultima = {
          cursoId: primeira.cursoId,
          concluidaEm: primeira.concluidaEm,
        };
        let todasConcluidas = true;
        for (const conclusao of outras) {
          if (conclusao.concluidaEm === null) {
            todasConcluidas = false;
            break;
          }
          const ordem =
            conclusao.concluidaEm.getTime() - ultima.concluidaEm.getTime();
          if (
            ordem > 0 ||
            (ordem === 0 &&
              conclusao.cursoId.localeCompare(ultima.cursoId) >= 0)
          )
            ultima = {
              cursoId: conclusao.cursoId,
              concluidaEm: conclusao.concluidaEm,
            };
        }
        if (!todasConcluidas) continue;
        const jornada = yield* this.#jornada(jornadaId);
        const certificadoId = certificadoIdSchema.parse(
          chave("jornada", jornadaId),
        );
        const codigoSelo = seloDemonstracao("jornada", jornadaId);
        const emitidoEm = ultima.concluidaEm.toISOString();
        aluno.certificados.push({
          id: certificadoId,
          tipo: "jornada",
          jornadaId,
          codigoSelo,
          emitidoEm,
        });
        aluno.selos.push({
          codigoSelo,
          tipo: "jornada",
          titulo: `Jornada ${jornada.nome}`,
          pessoa: aluno.usuario.nome,
          emitidoEm,
        });
      }
    });
  }

  /** Hidrata o histórico inicial sem publicar eventos. */
  #semear(usuario: PessoaMock) {
    return Effect.gen({ self: this }, function* () {
      const aluno: DadosAluno = {
        usuario,
        matriculas: new Map(),
        aulas: new Map(),
        certificados: [],
        selos: [],
        reflexoes: [],
        metaSemanal: usuario.metaSemanal,
      };
      this.#celula.valor.alunos.set(
        chaveAluno(usuario.empresaId, usuario.id),
        aluno,
      );
      if (!usuario.papeis.includes("aluno")) return;
      const agora = this.#referencia.getTime();
      const quando = (diasAtras: number) =>
        new Date(agora - diasAtras * DIA_MS);
      const catalogo = this.#catalogo;
      const cursoDaHistoria = (cursoSlug: string) => {
        const curso = catalogo.cursos.get(
          cursoIdSchema.parse(`curso-${cursoSlug}`),
        );
        return curso === undefined
          ? Effect.fail(
              new HistoriaDemonstracaoInvalidaMock({
                motivo: `História cita curso inexistente: ${cursoSlug}`,
              }),
            )
          : Effect.succeed(curso);
      };
      const aulaDaHistoria = (cursoSlug: string, posicao: number) =>
        Effect.flatMap(cursoDaHistoria(cursoSlug), (curso) => {
          const aula = curso.aulas[posicao];
          return aula === undefined
            ? Effect.fail(
                new HistoriaDemonstracaoInvalidaMock({
                  motivo: `História cita aula inexistente: ${cursoSlug}#${posicao}`,
                }),
              )
            : Effect.succeed(aula);
        });

      const historia = this.#historicoIndividual;
      const individual =
        historia.usuarioId === usuario.id &&
        historia.empresaId === usuario.empresaId;
      yield* this.#semearFatosDashboard(aluno, cursoDaHistoria, individual);
      if (!individual) return;

      for (const atividade of historia.atividades.toSorted(
        (a, b) => b.diasAtras - a.diasAtras,
      )) {
        const aula = yield* aulaDaHistoria(atividade.cursoSlug, atividade.aula);
        const momento = quando(atividade.diasAtras);
        if (aula.publicada.tipo === "ao_vivo") continue;
        const registro = aluno.aulas.get(aula.resumo.id);
        if (registro === undefined)
          return yield* Effect.fail(
            new HistoriaDemonstracaoInvalidaMock({
              motivo: `Atividade sem fato de progresso: ${aula.resumo.id}`,
            }),
          );
        const atualizado: RegistroAula = {
          ...registro,
          atualizadaEm: momento,
        };
        switch (aula.publicada.tipo) {
          case "texto":
            break;
          case "video": {
            const duracao = duracaoDoVideo(aula);
            if (duracao === null) break;
            const ate =
              atividade.fracaoVideo === null
                ? duracao
                : duracao * atividade.fracaoVideo;
            atualizado.trechos = juntarTrechos(
              atualizado.trechos,
              [{ inicioSegundos: 0, fimSegundos: ate }],
              duracao,
            );
            atualizado.posicaoSegundos = Math.min(ate, duracao);
            break;
          }
        }
        aluno.aulas.set(aula.resumo.id, atualizado);
      }
      for (const reflexao of historia.reflexoes) {
        const aula = yield* aulaDaHistoria(reflexao.cursoSlug, reflexao.aula);
        const pergunta = aula.publicada.blocos.find(
          (bloco) => bloco.tipo === "reflita",
        );
        if (pergunta === undefined || pergunta.tipo !== "reflita") {
          return yield* Effect.fail(
            new HistoriaDemonstracaoInvalidaMock({
              motivo: `Aula sem pergunta de reflexão: ${aula.resumo.id}`,
            }),
          );
        }
        this.#celula.valor.sequencia += 1;
        aluno.reflexoes.push({
          id: reflexaoIdSchema.parse(
            `reflexao-${this.#celula.valor.sequencia}`,
          ),
          aulaId: aula.resumo.id,
          cursoId: aula.cursoId,
          pergunta: pergunta.pergunta,
          texto: reflexao.texto,
          enviadaEm: quando(reflexao.diasAtras).toISOString(),
        });
      }
    });
  }
}
