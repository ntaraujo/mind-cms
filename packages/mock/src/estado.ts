import {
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

import type { AcervoMock } from "./conteudo-dados";
import type { AulaCatalogo, Catalogo, CursoCatalogo } from "./dados/catalogo";
import type { criarDadosCursos } from "./dados/membros-dashboard";
import type { EmpresasMock } from "./empresas";
import {
  criarCelulaEstadoProgresso,
  type ConteudoEvento,
  type SaidaEventos,
} from "./saida";
import { META_SEMANAL_PADRAO, type UsuarioMock } from "./dados/contas";

interface RegistroAula {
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
  readonly matriculas: Map<
    CursoId,
    {
      readonly id: MatriculaId;
      readonly em: Date;
      readonly concluidaEm: Date | null;
    }
  >;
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

/**
 * O estado do Progresso em memória. Cada ação segue a máquina de estados
 * do módulo: a primeira atividade num curso matricula, a primeira numa aula
 * a inicia, e a conclusão emite os certificados. Os eventos vão para a
 * saída na mesma operação que gravou o fato.
 */
export class EstadoProgresso {
  readonly #catalogo: Catalogo;
  readonly #cursosDashboard: ReturnType<typeof criarDadosCursos>;
  readonly #celula = criarCelulaEstadoProgresso();
  readonly #saida: SaidaEventos;
  readonly #cursosPublicadosDaJornada: AcervoMock["cursosPublicadosDaJornada"];

  readonly #empresas: EmpresasMock;
  readonly #historicoIndividual: HistoricoIndividualDemonstracao;
  readonly #referencia: Date;

  constructor(
    catalogo: Catalogo,
    empresas: EmpresasMock,
    usuarios: readonly PessoaMock[],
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
    for (const usuario of usuarios) this.adicionarUsuario(usuario);
  }

  aplicarPresenca(
    evento: Extract<EventoDominio, { tipo: "presenca.registrada" }>,
  ) {
    const anterior = this.#celula.valor;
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
      throw new Error("Presença sem titular ou aula publicada");
    const presencasRecebidas = new Set(anterior.presencasRecebidas);
    presencasRecebidas.add(evento.id);
    if (aluno.aulas.get(aulaId)?.situacao === "concluida") {
      this.#saida.registrarLote([], this.#celula, {
        ...anterior,
        presencasRecebidas,
      });
      return;
    }
    const agora = new Date(evento.ocorridoEm);
    const fatos: ConteudoEvento[] = [];
    const matriculas = new Map(aluno.matriculas);
    let sequencia = anterior.sequencia;
    if (!matriculas.has(cursoId)) {
      sequencia += 1;
      matriculas.set(cursoId, {
        id: matriculaIdSchema.parse(`matricula-${sequencia}`),
        em: agora,
        concluidaEm: null,
      });
      fatos.push({
        tipo: "matricula.criada",
        payload: this.#vinculo({ ...aluno, matriculas }, cursoId),
      });
    }
    const aulas = new Map(aluno.aulas);
    const existente = aulas.get(aulaId);
    if (existente === undefined) {
      fatos.push({
        tipo: "aula.iniciada",
        payload: this.#vinculoAula({ ...aluno, matriculas }, aula),
      });
    }
    const registro: RegistroAula =
      existente === undefined
        ? {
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
        ...this.#vinculoAula(preparado, aula),
        tempoAssistidoSegundos: null,
      },
    });
    const resultado = this.#emitirCertificados(
      preparado,
      cursoId,
      aulaId,
      agora,
      fatos,
      sequencia,
    );
    aulas.set(aulaId, registro);
    const matricula = matriculas.get(cursoId);
    if (matricula === undefined)
      throw new Error("Matrícula ausente durante presença");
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
      this.#celula,
      { alunos, sequencia: resultado.sequencia, presencasRecebidas },
    );
  }

  adicionarUsuario(usuario: PessoaMock): void {
    for (const vinculo of [
      { empresaId: usuario.empresaId, papeis: usuario.papeis },
      ...usuario.vinculosAdicionais,
    ]) {
      if (
        !this.#celula.valor.alunos.has(
          chaveAluno(vinculo.empresaId, usuario.id),
        )
      )
        this.#semear({
          ...usuario,
          empresaId: vinculo.empresaId,
          papeis: vinculo.papeis,
        });
    }
  }

  excluirUsuario(usuarioId: UsuarioId): void {
    for (const [chave, aluno] of this.#celula.valor.alunos) {
      if (aluno.usuario.id === usuarioId)
        this.#celula.valor.alunos.delete(chave);
    }
  }

  /**
   * O pacote da empresa, como o mock de Empresas guarda: jornadas inteiras e
   * cursos avulsos. O aluno só enxerga estes cursos.
   */
  cursosDaEmpresa(empresaId: EmpresaId): readonly CursoCatalogo[] {
    const { pacote } = this.#cadastro(empresaId);
    return [...this.#catalogo.cursos.values()].filter(
      (curso) =>
        pacote.jornadas.includes(curso.base.jornadaId) ||
        pacote.cursos.includes(curso.base.id),
    );
  }

  nomeDaEmpresa(empresaId: EmpresaId): string {
    return this.#cadastro(empresaId).nome;
  }

  aluno(empresaId: EmpresaId, usuarioId: UsuarioId): DadosAluno {
    const aluno = this.#celula.valor.alunos.get(
      chaveAluno(empresaId, usuarioId),
    );
    if (aluno === undefined) {
      throw new Error(`Aluno ${usuarioId} não existe no mock`);
    }
    return aluno;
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
    const registro = this.aluno(empresaId, usuarioId).aulas.get(aulaId);
    return {
      tipo,
      aulaId,
      situacao: registro === undefined ? "nao_iniciada" : registro.situacao,
    } satisfies ProgressoAula;
  }

  progressoAula(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    limiteVideo: number,
  ): ProgressoAula {
    const registro = this.aluno(empresaId, usuarioId).aulas.get(aula.resumo.id);
    const situacao: SituacaoAula =
      registro === undefined ? "nao_iniciada" : registro.situacao;
    switch (aula.publicada.tipo) {
      case "texto":
      case "ao_vivo":
        return this.progressoAulaSemVideo(
          empresaId,
          usuarioId,
          aula.resumo.id,
          aula.publicada.tipo,
        );
      case "video": {
        const duracao = duracaoDoVideo(aula);
        return {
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
      }
    }
  }

  progressoCurso(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    curso: CursoCatalogo,
    limiteVideo: number,
  ): ProgressoCurso {
    const resumo = this.resumoCurso(empresaId, usuarioId, curso);
    const aulas = curso.aulas.map((aula) =>
      this.progressoAula(empresaId, usuarioId, aula, limiteVideo),
    );
    return { ...resumo, aulas };
  }

  resumoCurso(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    curso: CursoCatalogo,
  ) {
    const aluno = this.aluno(empresaId, usuarioId);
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
  ): ProgressoDoAluno | null {
    const aluno = this.#celula.valor.alunos.get(
      chaveAluno(empresaId, usuarioId),
    );
    if (
      aluno === undefined ||
      aluno.usuario.empresaId !== empresaId ||
      !aluno.usuario.papeis.includes("aluno")
    )
      return null;

    const cursos = this.cursosDaEmpresa(empresaId).flatMap((curso) => {
      const { cursoId, aulasConcluidas, totalAulas, ultimaAtividadeEm } =
        this.resumoCurso(empresaId, usuarioId, curso);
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
    });
    return {
      usuarioId,
      cursos,
      aulas: this.atividadesRecomendacao(empresaId, usuarioId),
    };
  }

  atividadesRecomendacao(empresaId: EmpresaId, usuarioId: UsuarioId) {
    return [...this.aluno(empresaId, usuarioId).aulas].map(
      ([aulaId, registro]) => {
        const aula = this.#catalogo.aulas.get(aulaId);
        if (aula === undefined)
          throw new Error(`Aula ${aulaId} não existe no mock`);
        return {
          aulaId,
          cursoId: aula.cursoId,
          situacao: registro.situacao,
          atualizadaEm: registro.atualizadaEm.toISOString(),
          concluidaEm:
            registro.concluidaEm === null
              ? null
              : registro.concluidaEm.toISOString(),
        };
      },
    );
  }

  paraRecomendacao(empresaId: EmpresaId, usuarioId: UsuarioId) {
    const aluno = this.aluno(empresaId, usuarioId);
    return {
      matriculas: [...aluno.matriculas].map(([cursoId, matricula]) => ({
        cursoId,
        matriculadoEm: matricula.em.toISOString(),
        concluidaEm:
          matricula.concluidaEm === null
            ? null
            : matricula.concluidaEm.toISOString(),
      })),
      aulas: this.atividadesRecomendacao(empresaId, usuarioId),
      aulasComReflexao: [
        ...new Set(aluno.reflexoes.map((reflexao) => reflexao.aulaId)),
      ],
    };
  }

  /** Matricular de novo não muda nada: a matrícula já existe. */
  matricular(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    curso: CursoCatalogo,
    agora: Date,
  ): void {
    const aluno = this.aluno(empresaId, usuarioId);
    if (aluno.matriculas.has(curso.base.id)) return;
    const anterior = this.#celula.valor;
    const sequencia = anterior.sequencia + 1;
    const matriculas = new Map(aluno.matriculas);
    matriculas.set(curso.base.id, {
      id: matriculaIdSchema.parse(`matricula-${sequencia}`),
      em: agora,
      concluidaEm: null,
    });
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
            payload: this.#vinculo(atualizado, curso.base.id),
          },
        },
      ],
      this.#celula,
      { ...anterior, alunos, sequencia },
    );
  }

  concluirTexto(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    agora: Date,
  ): readonly Certificado[] {
    const registro = this.#iniciar(empresaId, usuarioId, aula, agora);
    const tempoAssistidoSegundos =
      aula.publicada.tipo === "video" && registro.trechos.length > 0
        ? somaTrechos(registro.trechos)
        : null;
    return this.#concluir(
      empresaId,
      usuarioId,
      aula,
      agora,
      tempoAssistidoSegundos,
    );
  }

  registrarVideo(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    posicaoSegundos: number,
    trechos: readonly TrechoAssistido[],
    agora: Date,
    limiteVideo: number,
  ): readonly Certificado[] {
    const registro = this.#iniciar(empresaId, usuarioId, aula, agora);
    const duracao = duracaoDoVideo(aula);
    if (duracao === null) return [];
    registro.trechos = juntarTrechos(registro.trechos, trechos, duracao);
    registro.posicaoSegundos = Math.min(posicaoSegundos, duracao);
    if (somaTrechos(registro.trechos) / duracao >= limiteVideo) {
      return this.#concluir(
        empresaId,
        usuarioId,
        aula,
        agora,
        aula.publicada.tipo === "video" ? somaTrechos(registro.trechos) : null,
      );
    }
    return [];
  }

  enviarReflexao(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    texto: string,
    agora: Date,
  ): Reflexao {
    const aluno = this.aluno(empresaId, usuarioId);
    const pergunta = aula.publicada.blocos.find(
      (bloco) => bloco.tipo === "reflita",
    );
    if (pergunta === undefined || pergunta.tipo !== "reflita") {
      throw new Error(`Aula sem pergunta de reflexão: ${aula.resumo.id}`);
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
  }

  metaSemanal(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    agora: Date,
  ): MetaSemanal {
    const aluno = this.aluno(empresaId, usuarioId);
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
    };
  }

  definirMeta(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    aulasPorSemana: number,
  ): void {
    this.aluno(empresaId, usuarioId).metaSemanal = aulasPorSemana;
  }

  registros(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
  ): ReadonlyMap<AulaId, Readonly<RegistroAula>> {
    return this.aluno(empresaId, usuarioId).aulas;
  }

  #cadastro(empresaId: EmpresaId) {
    const empresa = this.#empresas.get(empresaId);
    if (empresa === undefined) {
      throw new Error(`Empresa ${empresaId} não existe no mock de Empresas`);
    }
    return empresa;
  }

  /** O vínculo do Progresso que os eventos de matrícula e aula carregam. */
  #vinculo(aluno: DadosAluno, cursoId: CursoId) {
    const matricula = aluno.matriculas.get(cursoId);
    const curso = this.#catalogo.cursos.get(cursoId);
    if (matricula === undefined || curso === undefined) {
      throw new Error(
        `Evento de ${cursoId} sem matrícula de ${aluno.usuario.id}`,
      );
    }
    return {
      matriculaId: matricula.id,
      usuarioId: aluno.usuario.id,
      cursoId,
      jornadaId: curso.base.jornadaId,
    };
  }

  #vinculoAula(aluno: DadosAluno, aula: AulaCatalogo) {
    return {
      ...this.#vinculo(aluno, aula.cursoId),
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
    aula: AulaCatalogo,
    agora: Date,
  ): RegistroAula {
    const curso = this.#catalogo.cursos.get(aula.cursoId);
    if (curso === undefined) {
      throw new Error(`Aula ${aula.resumo.id} cita curso fora do catálogo`);
    }
    this.matricular(empresaId, usuarioId, curso, agora);
    const aluno = this.aluno(empresaId, usuarioId);
    const existente = aluno.aulas.get(aula.resumo.id);
    if (existente !== undefined) {
      existente.atualizadaEm = agora;
      return existente;
    }
    const registro: RegistroAula = {
      situacao: "em_andamento",
      atualizadaEm: agora,
      concluidaEm: null,
      posicaoSegundos: 0,
      trechos: [],
    };
    aluno.aulas.set(aula.resumo.id, registro);
    this.#emitir(aluno, agora, {
      tipo: "aula.iniciada",
      payload: this.#vinculoAula(aluno, aula),
    });
    const atual = this.aluno(empresaId, usuarioId).aulas.get(aula.resumo.id);
    if (atual === undefined) {
      throw new Error(`Aula ${aula.resumo.id} ausente após início`);
    }
    return atual;
  }

  #concluir(
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    agora: Date,
    tempoAssistidoSegundos: number | null,
  ): readonly Certificado[] {
    const aluno = this.aluno(empresaId, usuarioId);
    const registro = aluno.aulas.get(aula.resumo.id);
    if (registro === undefined || registro.situacao === "concluida") return [];
    const matricula = aluno.matriculas.get(aula.cursoId);
    if (matricula === undefined) {
      throw new Error("Matrícula ausente durante conclusão");
    }
    const fatos: ConteudoEvento[] = [
      {
        tipo: "aula.concluida",
        payload: {
          ...this.#vinculoAula(aluno, aula),
          tempoAssistidoSegundos,
        },
      },
    ];
    const { certificados, selos, sequencia, concluiu } =
      this.#emitirCertificados(
        aluno,
        aula.cursoId,
        aula.resumo.id,
        agora,
        fatos,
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
      matriculas.set(aula.cursoId, { ...matricula, concluidaEm: agora });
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
      this.#celula,
      estado,
    );
    return certificados;
  }

  #emitirCertificados(
    aluno: DadosAluno,
    cursoId: CursoId,
    aulaConcluidaId: AulaId,
    agora: Date,
    fatos: ConteudoEvento[],
    sequenciaInicial = this.#celula.valor.sequencia,
  ) {
    const concluido = (curso: CursoCatalogo) =>
      curso.aulas.length > 0 &&
      curso.aulas.every(
        (aula) =>
          aula.resumo.id === aulaConcluidaId ||
          aluno.aulas.get(aula.resumo.id)?.situacao === "concluida",
      );
    const curso = this.#catalogo.cursos.get(cursoId);
    const matricula = aluno.matriculas.get(cursoId);
    if (curso === undefined || matricula === undefined) {
      throw new Error("Curso ou matrícula ausente durante conclusão");
    }
    if (matricula.concluidaEm === null && !concluido(curso)) {
      return {
        certificados: [],
        selos: [],
        sequencia: sequenciaInicial,
        concluiu: false,
      };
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
      selos.push({
        codigoSelo: certificado.codigoSelo,
        tipo: certificado.tipo,
        titulo: curso.base.titulo,
        pessoa: aluno.usuario.nome,
        emitidoEm: certificado.emitidoEm,
      });
      fatos.push({
        tipo: "curso.concluido",
        payload: this.#vinculo(aluno, cursoId),
      });
    }
    const daJornada = this.#cursosPublicadosDaJornada(
      this.#cadastro(aluno.usuario.empresaId).pacote,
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
      const jornada = this.#catalogo.jornadas.find(
        (item) => item.id === curso.base.jornadaId,
      );
      if (jornada === undefined)
        throw new Error("Jornada ausente durante emissão de certificado");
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
  }

  /** Matrícula e atividade da coorte usam os mesmos fatos que o dashboard. */
  #semearFatosDashboard(
    { id, empresaId }: PessoaMock,
    cursoDaHistoria: (slug: string) => CursoCatalogo,
    historicoIndividual: boolean,
  ): void {
    const pertence = (fato: { alunoId: string; empresaId: string }) =>
      fato.alunoId === id && fato.empresaId === empresaId;
    const slug = (cursoId: string) => cursoId.replace(/^curso-/, "");
    const aluno = this.aluno(empresaId, id);
    for (const fato of this.#cursosDashboard.matriculas.filter(pertence)) {
      const curso = cursoDaHistoria(slug(fato.cursoId));
      this.#celula.valor.sequencia += 1;
      aluno.matriculas.set(curso.base.id, {
        id: matriculaIdSchema.parse(
          `matricula-${this.#celula.valor.sequencia}`,
        ),
        em: new Date(fato.data),
        concluidaEm: null,
      });
    }

    for (const fato of this.#cursosDashboard.inicios.filter(pertence)) {
      aluno.aulas.set(aulaIdSchema.parse(fato.aulaId), {
        situacao: "em_andamento",
        atualizadaEm: new Date(fato.data),
        concluidaEm: null,
        posicaoSegundos: 0,
        trechos: [],
      });
    }
    for (const fato of this.#cursosDashboard.conclusoesAula.filter(pertence)) {
      const aula = this.#catalogo.aulas.get(aulaIdSchema.parse(fato.aulaId));
      if (aula === undefined)
        throw new Error(`História cita aula inexistente: ${fato.aulaId}`);
      const em = new Date(fato.data);
      const duracao = duracaoDoVideo(aula);
      aluno.aulas.set(aula.resumo.id, {
        situacao: "concluida",
        atualizadaEm: em,
        concluidaEm: em,
        posicaoSegundos: duracao === null || historicoIndividual ? 0 : duracao,
        trechos: duracao === null || historicoIndividual ? [] : [[0, duracao]],
      });
    }
    for (const fato of this.#cursosDashboard.conclusoesCurso.filter(pertence)) {
      const curso = cursoDaHistoria(slug(fato.cursoId));
      const matricula = aluno.matriculas.get(curso.base.id);
      if (matricula === undefined)
        throw new Error(`Conclusão sem matrícula: ${fato.cursoId}`);
      aluno.matriculas.set(curso.base.id, {
        ...matricula,
        concluidaEm: new Date(fato.data),
      });
    }
    const chave = (tipo: "curso" | "jornada", alvo: string) =>
      encodeURIComponent(
        JSON.stringify(["certificado-demonstracao", empresaId, id, tipo, alvo]),
      );
    for (const [cursoId, matricula] of aluno.matriculas) {
      if (matricula.concluidaEm === null) continue;
      const curso = this.#catalogo.cursos.get(cursoId);
      if (curso === undefined)
        throw new Error(`Curso histórico ausente: ${cursoId}`);
      const codigoSelo = chave("curso", cursoId);
      const emitidoEm = matricula.concluidaEm.toISOString();
      aluno.certificados.push({
        id: certificadoIdSchema.parse(codigoSelo),
        tipo: "curso",
        cursoId,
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
    const jornadas = new Set(
      [...aluno.matriculas.keys()].map((cursoId) => {
        const curso = this.#catalogo.cursos.get(cursoId);
        if (curso === undefined)
          throw new Error(`Curso histórico ausente: ${cursoId}`);
        return curso.base.jornadaId;
      }),
    );
    for (const jornadaId of jornadas) {
      const cursos = this.#cursosPublicadosDaJornada(
        this.#cadastro(empresaId).pacote,
        jornadaId,
      );
      if (
        cursos.length === 0 ||
        !cursos.every((cursoId) => {
          const matricula = aluno.matriculas.get(cursoId);
          return matricula !== undefined && matricula.concluidaEm !== null;
        })
      )
        continue;
      const conclusoes = cursos.map((cursoId) => {
        const matricula = aluno.matriculas.get(cursoId);
        if (matricula === undefined || matricula.concluidaEm === null)
          throw new Error(`Conclusão histórica ausente: ${cursoId}`);
        return { cursoId, concluidaEm: matricula.concluidaEm };
      });
      const ultima = conclusoes
        .toSorted((a, b) => {
          const ordem = a.concluidaEm.getTime() - b.concluidaEm.getTime();
          return ordem === 0 ? a.cursoId.localeCompare(b.cursoId) : ordem;
        })
        .at(-1);
      if (ultima === undefined) throw new Error("Conclusão de jornada ausente");
      const jornada = this.#catalogo.jornadas.find(
        (item) => item.id === jornadaId,
      );
      if (jornada === undefined)
        throw new Error(`Jornada ausente: ${jornadaId}`);
      const codigoSelo = chave("jornada", jornadaId);
      const emitidoEm = ultima.concluidaEm.toISOString();
      aluno.certificados.push({
        id: certificadoIdSchema.parse(codigoSelo),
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
  }

  /** Hidrata o histórico inicial sem publicar eventos. */
  #semear(usuario: PessoaMock): void {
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
    const quando = (diasAtras: number) => new Date(agora - diasAtras * DIA_MS);
    const cursoDaHistoria = (cursoSlug: string) => {
      const curso = this.#catalogo.cursos.get(
        cursoIdSchema.parse(`curso-${cursoSlug}`),
      );
      if (curso === undefined) {
        throw new Error(`História cita curso inexistente: ${cursoSlug}`);
      }
      return curso;
    };
    const aulaDaHistoria = (cursoSlug: string, posicao: number) => {
      const aula = cursoDaHistoria(cursoSlug).aulas[posicao];
      if (aula === undefined) {
        throw new Error(
          `História cita aula inexistente: ${cursoSlug}#${posicao}`,
        );
      }
      return aula;
    };

    const historia = this.#historicoIndividual;
    const individual =
      historia.usuarioId === usuario.id &&
      historia.empresaId === usuario.empresaId;
    this.#semearFatosDashboard(usuario, cursoDaHistoria, individual);
    if (!individual) return;

    for (const atividade of historia.atividades.toSorted(
      (a, b) => b.diasAtras - a.diasAtras,
    )) {
      const aula = aulaDaHistoria(atividade.cursoSlug, atividade.aula);
      const momento = quando(atividade.diasAtras);
      if (aula.publicada.tipo === "ao_vivo") continue;
      const registro = aluno.aulas.get(aula.resumo.id);
      if (registro === undefined)
        throw new Error(`Atividade sem fato de progresso: ${aula.resumo.id}`);
      const atualizado: RegistroAula = { ...registro, atualizadaEm: momento };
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
      const aula = aulaDaHistoria(reflexao.cursoSlug, reflexao.aula);
      const pergunta = aula.publicada.blocos.find(
        (bloco) => bloco.tipo === "reflita",
      );
      if (pergunta === undefined || pergunta.tipo !== "reflita") {
        throw new Error(`Aula sem pergunta de reflexão: ${aula.resumo.id}`);
      }
      this.#celula.valor.sequencia += 1;
      aluno.reflexoes.push({
        id: reflexaoIdSchema.parse(`reflexao-${this.#celula.valor.sequencia}`),
        aulaId: aula.resumo.id,
        cursoId: aula.cursoId,
        pergunta: pergunta.pergunta,
        texto: reflexao.texto,
        enviadaEm: quando(reflexao.diasAtras).toISOString(),
      });
    }
  }
}
