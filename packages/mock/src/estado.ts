import {
  certificadoIdSchema,
  cursoIdSchema,
  matriculaIdSchema,
  reflexaoIdSchema,
  type AulaId,
  type Certificado,
  type CursoId,
  type EmpresaId,
  type MatriculaId,
  type MetaSemanal,
  type ProgressoAula,
  type ProgressoCurso,
  type ProgressoDoAluno,
  type Reflexao,
  type SituacaoAula,
  type TrechoAssistido,
  type UsuarioId,
} from "@mind/contrato";

import type { AulaCatalogo, Catalogo, CursoCatalogo } from "./dados/catalogo";
import { cursosDashboardMock } from "./dados/membros-dashboard";
import type { EmpresasMock } from "./empresas";
import {
  criarCelulaEstadoProgresso,
  type ConteudoEvento,
  type SaidaEventos,
} from "./saida";
import {
  FRACAO_VIDEO_PARA_CONCLUIR,
  META_SEMANAL_PADRAO,
  type UsuarioMock,
} from "./dados/contas";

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
    { readonly id: MatriculaId; readonly em: Date }
  >;
  readonly aulas: Map<AulaId, RegistroAula>;
  readonly certificados: Certificado[];
  readonly reflexoes: Reflexao[];
  metaSemanal: number | null;
}

export interface ProjecaoProgressoMock {
  readonly alunos: Map<UsuarioId, DadosAluno>;
  sequencia: number;
}

const DIA_MS = 24 * 60 * 60 * 1000;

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

/** Duração do vídeo da aula: a do bloco de vídeo que ela publica. */
export const duracaoDoVideo = (aula: AulaCatalogo): number => {
  const video = aula.publicada.blocos.find((bloco) => bloco.tipo === "video");
  if (video === undefined || video.tipo !== "video") {
    throw new Error(`Aula de vídeo sem bloco de vídeo: ${aula.resumo.id}`);
  }
  return video.duracaoSegundos;
};

/**
 * O estado do Progresso em memória. Cada ação segue a máquina de estados
 * do módulo: a primeira atividade num curso matricula, a primeira numa aula
 * a inicia, e a conclusão emite os certificados. Os eventos vão para a
 * saída na mesma operação que gravou o fato.
 */
export class EstadoProgresso {
  readonly #catalogo: Catalogo;
  readonly #celula = criarCelulaEstadoProgresso();
  readonly #saida: SaidaEventos;

  readonly #empresas: EmpresasMock;

  constructor(
    catalogo: Catalogo,
    empresas: EmpresasMock,
    usuarios: readonly PessoaMock[],
    saida: SaidaEventos,
  ) {
    this.#saida = saida;
    this.#catalogo = catalogo;
    this.#empresas = empresas;
    for (const usuario of usuarios) this.#semear(usuario);
    saida.ouvir((evento) => {
      if (evento.tipo !== "presenca.registrada") return;
      const { usuarioId, aulaId, cursoId, eventoId } = evento.payload;
      const aluno = this.#celula.valor.alunos.get(usuarioId);
      const aula = this.#catalogo.aulas.get(aulaId);
      if (
        aluno === undefined ||
        aluno.usuario.empresaId !== evento.empresa ||
        aluno.aulas.get(aulaId)?.situacao === "concluida" ||
        aula === undefined ||
        aula.cursoId !== cursoId ||
        aula.publicada.tipo !== "ao_vivo" ||
        aula.publicada.encontro.id !== eventoId ||
        !this.cursosDaEmpresa(evento.empresa).some(
          (curso) => curso.base.id === cursoId,
        )
      )
        return;
      const agora = new Date(evento.ocorridoEm);
      this.#iniciar(usuarioId, aula, agora);
      this.#concluir(usuarioId, aula, agora, null);
    });
  }

  adicionarUsuario(usuario: PessoaMock): void {
    if (!this.#celula.valor.alunos.has(usuario.id)) this.#semear(usuario);
  }

  excluirUsuario(empresaId: EmpresaId, usuarioId: UsuarioId): void {
    if (
      this.#celula.valor.alunos.get(usuarioId)?.usuario.empresaId === empresaId
    ) {
      this.#celula.valor.alunos.delete(usuarioId);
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

  aluno(usuarioId: UsuarioId): DadosAluno {
    const aluno = this.#celula.valor.alunos.get(usuarioId);
    if (aluno === undefined) {
      throw new Error(`Aluno ${usuarioId} não existe no mock`);
    }
    return aluno;
  }

  alunos(): readonly DadosAluno[] {
    return [...this.#celula.valor.alunos.values()];
  }

  progressoAula(usuarioId: UsuarioId, aula: AulaCatalogo): ProgressoAula {
    const registro = this.aluno(usuarioId).aulas.get(aula.resumo.id);
    const situacao: SituacaoAula =
      registro === undefined ? "nao_iniciada" : registro.situacao;
    switch (aula.publicada.tipo) {
      case "texto":
      case "ao_vivo":
        return { tipo: aula.publicada.tipo, aulaId: aula.resumo.id, situacao };
      case "video":
        return {
          tipo: "video",
          aulaId: aula.resumo.id,
          situacao,
          posicaoSegundos:
            registro === undefined ? 0 : registro.posicaoSegundos,
          fracaoAssistida:
            registro === undefined
              ? 0
              : Math.min(
                  1,
                  somaTrechos(registro.trechos) / duracaoDoVideo(aula),
                ),
          fracaoParaConcluir: FRACAO_VIDEO_PARA_CONCLUIR,
        };
    }
  }

  progressoCurso(usuarioId: UsuarioId, curso: CursoCatalogo): ProgressoCurso {
    const aluno = this.aluno(usuarioId);
    const aulas = curso.aulas.map((aula) =>
      this.progressoAula(usuarioId, aula),
    );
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
      aulas,
      aulasConcluidas: aulas.filter((aula) => aula.situacao === "concluida")
        .length,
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
    const aluno = this.#celula.valor.alunos.get(usuarioId);
    if (
      aluno === undefined ||
      aluno.usuario.empresaId !== empresaId ||
      !aluno.usuario.papeis.includes("aluno")
    )
      return null;

    const cursos = this.cursosDaEmpresa(empresaId).flatMap((curso) => {
      const {
        cursoId,
        matricula,
        aulasConcluidas,
        totalAulas,
        ultimaAtividadeEm,
      } = this.progressoCurso(usuarioId, curso);
      return matricula === null
        ? []
        : [
            {
              cursoId,
              matriculadoEm: matricula.matriculadoEm,
              aulasConcluidas,
              totalAulas,
              ultimaAtividadeEm,
            },
          ];
    });
    return { usuarioId, cursos, aulas: this.atividadesRecomendacao(usuarioId) };
  }

  atividadesRecomendacao(usuarioId: UsuarioId) {
    return [...this.aluno(usuarioId).aulas].map(([aulaId, registro]) => {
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
    });
  }

  paraRecomendacao(usuarioId: UsuarioId) {
    const aluno = this.aluno(usuarioId);
    return {
      matriculas: [...aluno.matriculas].map(([cursoId, matricula]) => ({
        cursoId,
        matriculadoEm: matricula.em.toISOString(),
      })),
      aulas: this.atividadesRecomendacao(usuarioId),
      aulasComReflexao: [
        ...new Set(aluno.reflexoes.map((reflexao) => reflexao.aulaId)),
      ],
    };
  }

  /** Matricular de novo não muda nada: a matrícula já existe. */
  matricular(usuarioId: UsuarioId, curso: CursoCatalogo, agora: Date): void {
    const aluno = this.aluno(usuarioId);
    if (aluno.matriculas.has(curso.base.id)) return;
    this.#celula.valor.sequencia += 1;
    aluno.matriculas.set(curso.base.id, {
      id: matriculaIdSchema.parse(`matricula-${this.#celula.valor.sequencia}`),
      em: agora,
    });
    this.#emitir(aluno, agora, {
      tipo: "matricula.criada",
      payload: this.#vinculo(aluno, curso.base.id),
    });
  }

  concluirTexto(
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    agora: Date,
  ): readonly Certificado[] {
    const registro = this.#iniciar(usuarioId, aula, agora);
    const tempoAssistidoSegundos =
      aula.publicada.tipo === "video" && registro.trechos.length > 0
        ? somaTrechos(registro.trechos)
        : null;
    return this.#concluir(usuarioId, aula, agora, tempoAssistidoSegundos);
  }

  registrarVideo(
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    posicaoSegundos: number,
    trechos: readonly TrechoAssistido[],
    agora: Date,
  ): readonly Certificado[] {
    const registro = this.#iniciar(usuarioId, aula, agora);
    const duracao = duracaoDoVideo(aula);
    registro.trechos = juntarTrechos(registro.trechos, trechos, duracao);
    registro.posicaoSegundos = Math.min(posicaoSegundos, duracao);
    if (somaTrechos(registro.trechos) / duracao >= FRACAO_VIDEO_PARA_CONCLUIR) {
      return this.#concluir(
        usuarioId,
        aula,
        agora,
        aula.publicada.tipo === "video" ? somaTrechos(registro.trechos) : null,
      );
    }
    return [];
  }

  enviarReflexao(
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    texto: string,
    agora: Date,
  ): Reflexao {
    const aluno = this.aluno(usuarioId);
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

  metaSemanal(usuarioId: UsuarioId, agora: Date): MetaSemanal {
    const aluno = this.aluno(usuarioId);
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

  definirMeta(usuarioId: UsuarioId, aulasPorSemana: number): void {
    this.aluno(usuarioId).metaSemanal = aulasPorSemana;
  }

  registros(usuarioId: UsuarioId): ReadonlyMap<AulaId, Readonly<RegistroAula>> {
    return this.aluno(usuarioId).aulas;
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
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    agora: Date,
  ): RegistroAula {
    const curso = this.#catalogo.cursos.get(aula.cursoId);
    if (curso === undefined) {
      throw new Error(`Aula ${aula.resumo.id} cita curso fora do catálogo`);
    }
    this.matricular(usuarioId, curso, agora);
    const aluno = this.aluno(usuarioId);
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
    const atual = this.aluno(usuarioId).aulas.get(aula.resumo.id);
    if (atual === undefined) {
      throw new Error(`Aula ${aula.resumo.id} ausente após início`);
    }
    return atual;
  }

  #concluir(
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    agora: Date,
    tempoAssistidoSegundos: number | null,
  ): readonly Certificado[] {
    const aluno = this.aluno(usuarioId);
    const registro = aluno.aulas.get(aula.resumo.id);
    if (registro === undefined || registro.situacao === "concluida") return [];
    const fatos: ConteudoEvento[] = [
      {
        tipo: "aula.concluida",
        payload: {
          ...this.#vinculoAula(aluno, aula),
          tempoAssistidoSegundos,
        },
      },
    ];
    const { certificados, sequencia } = this.#emitirCertificados(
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
    const alunos = new Map(this.#celula.valor.alunos);
    alunos.set(usuarioId, {
      ...aluno,
      aulas,
      certificados: [...aluno.certificados, ...certificados],
    });
    const estado = { alunos, sequencia };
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
  ) {
    const concluido = (curso: CursoCatalogo) =>
      curso.aulas.every(
        (aula) =>
          aula.resumo.id === aulaConcluidaId ||
          aluno.aulas.get(aula.resumo.id)?.situacao === "concluida",
      );
    const curso = this.#catalogo.cursos.get(cursoId);
    if (curso === undefined || !concluido(curso)) {
      return {
        certificados: [],
        sequencia: this.#celula.valor.sequencia,
      };
    }

    const emitidos: Certificado[] = [];
    let sequencia = this.#celula.valor.sequencia;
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
    if (
      !aluno.certificados.some(
        (certificado) =>
          certificado.tipo === "curso" && certificado.cursoId === cursoId,
      )
    ) {
      const certificado: Certificado = {
        tipo: "curso",
        id: novoCertificadoId(),
        cursoId,
        emitidoEm: agora.toISOString(),
        codigoSelo: novoSelo(),
      };
      emitidos.push(certificado);
      fatos.push({
        tipo: "curso.concluido",
        payload: this.#vinculo(aluno, cursoId),
      });
    }
    // O certificado da jornada considera os cursos dela que estão no pacote
    // da empresa: é a mesma régua que a tela usa para mostrar a jornada.
    const daJornada = this.cursosDaEmpresa(aluno.usuario.empresaId).filter(
      (item) => item.base.jornadaId === curso.base.jornadaId,
    );
    if (
      !aluno.certificados.some(
        (certificado) =>
          certificado.tipo === "jornada" &&
          certificado.jornadaId === curso.base.jornadaId,
      ) &&
      daJornada.every(concluido)
    ) {
      const certificado: Certificado = {
        tipo: "jornada",
        id: novoCertificadoId(),
        jornadaId: curso.base.jornadaId,
        emitidoEm: agora.toISOString(),
        codigoSelo: novoSelo(),
      };
      emitidos.push(certificado);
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
    return { certificados: emitidos, sequencia };
  }

  /** Matrícula e atividade da coorte usam os mesmos fatos que o dashboard. */
  #semearFatosDashboard(
    { id, empresaId }: PessoaMock,
    cursoDaHistoria: (slug: string) => CursoCatalogo,
    aulaDaHistoria: (slug: string, ordem: number) => AulaCatalogo,
  ): void {
    const pertence = (fato: { alunoId: string; empresaId: string }) =>
      fato.alunoId === id && fato.empresaId === empresaId;
    const slug = (cursoId: string) => cursoId.replace(/^curso-/, "");
    for (const fato of cursosDashboardMock.matriculas.filter(pertence)) {
      this.matricular(
        id,
        cursoDaHistoria(slug(fato.cursoId)),
        new Date(fato.data),
      );
    }

    const atividades = [
      ...cursosDashboardMock.inicios
        .filter(pertence)
        .map((fato) => ({ ...fato, acao: "iniciar" as const })),
      ...cursosDashboardMock.conclusoesAula
        .filter(pertence)
        .map((fato) => ({ ...fato, acao: "concluir" as const })),
    ].sort((a, b) => a.data.localeCompare(b.data));
    for (const fato of atividades) {
      const aula = aulaDaHistoria(slug(fato.cursoId), fato.ordemAula);
      const em = new Date(fato.data);
      if (fato.acao === "iniciar") {
        this.#iniciar(id, aula, em);
      } else if (aula.publicada.tipo === "texto") {
        this.concluirTexto(id, aula, em);
      } else {
        const ate = duracaoDoVideo(aula);
        this.registrarVideo(
          id,
          aula,
          ate,
          [{ inicioSegundos: 0, fimSegundos: ate }],
          em,
        );
      }
    }
  }

  /** O histórico inicial passa pelas mesmas ações do aluno. */
  #semear(usuario: PessoaMock): void {
    const aluno: DadosAluno = {
      usuario,
      matriculas: new Map(),
      aulas: new Map(),
      certificados: [],
      reflexoes: [],
      metaSemanal: usuario.metaSemanal,
    };
    this.#celula.valor.alunos.set(usuario.id, aluno);
    if (!usuario.papeis.includes("aluno")) return;
    const agora = Date.now();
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

    this.#semearFatosDashboard(usuario, cursoDaHistoria, aulaDaHistoria);

    for (const matricula of usuario.matriculas) {
      this.matricular(
        usuario.id,
        cursoDaHistoria(matricula.cursoSlug),
        quando(matricula.diasAtras),
      );
    }
    for (const atividade of usuario.atividades) {
      const aula = aulaDaHistoria(atividade.cursoSlug, atividade.aula);
      const momento = quando(atividade.diasAtras);
      switch (aula.publicada.tipo) {
        case "texto":
          this.concluirTexto(usuario.id, aula, momento);
          break;
        case "video": {
          const duracao = duracaoDoVideo(aula);
          const ate =
            atividade.fracaoVideo === null
              ? duracao
              : duracao * atividade.fracaoVideo;
          this.registrarVideo(
            usuario.id,
            aula,
            ate,
            [{ inicioSegundos: 0, fimSegundos: ate }],
            momento,
          );
          break;
        }
      }
    }
    for (const reflexao of usuario.reflexoes) {
      this.enviarReflexao(
        usuario.id,
        aulaDaHistoria(reflexao.cursoSlug, reflexao.aula),
        reflexao.texto,
        quando(reflexao.diasAtras),
      );
    }
  }
}
