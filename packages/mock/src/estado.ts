import {
  certificadoIdSchema,
  cursoIdSchema,
  reflexaoIdSchema,
  type AulaId,
  type Certificado,
  type CursoId,
  type EmpresaId,
  type MetaSemanal,
  type ProgressoAula,
  type ProgressoCurso,
  type Reflexao,
  type SituacaoAula,
  type TrechoAssistido,
  type UsuarioId,
} from "@mind/contrato";

import type { AulaCatalogo, Catalogo, CursoCatalogo } from "./dados/catalogo";
import {
  FRACAO_VIDEO_PARA_CONCLUIR,
  META_SEMANAL_PADRAO,
  empresasDemo,
  type EmpresaDemo,
  type UsuarioDemo,
} from "./dados/demonstracao";

interface RegistroAula {
  situacao: SituacaoAula;
  atualizadaEm: Date;
  concluidaEm: Date | null;
  posicaoSegundos: number;
  /** Trechos únicos já assistidos, ordenados e sem sobreposição. */
  trechos: [number, number][];
}

interface DadosAluno {
  readonly usuario: UsuarioDemo;
  readonly empresa: EmpresaDemo;
  readonly aulas: Map<AulaId, RegistroAula>;
  readonly certificados: Certificado[];
  readonly reflexoes: Reflexao[];
  metaSemanal: number | null;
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

export class EstadoProgresso {
  readonly #catalogo: Catalogo;
  readonly #alunos = new Map<UsuarioId, DadosAluno>();
  #sequencia = 0;

  constructor(catalogo: Catalogo, usuarios: readonly UsuarioDemo[]) {
    this.#catalogo = catalogo;
    for (const usuario of usuarios) this.#semear(usuario);
  }

  /** Slugs do pacote viram ids do catálogo; o aluno só enxerga estes cursos. */
  cursosDaEmpresa(empresaId: EmpresaId): readonly CursoCatalogo[] {
    const empresa = this.#empresa(empresaId);
    return [...this.#catalogo.cursos.values()].filter((curso) =>
      empresa.pacote.includes(curso.resumo.id.replace(/^curso-/, "")),
    );
  }

  empresa(empresaId: EmpresaId): EmpresaDemo {
    return this.#empresa(empresaId);
  }

  aluno(usuarioId: UsuarioId): DadosAluno {
    const aluno = this.#alunos.get(usuarioId);
    if (aluno === undefined) {
      throw new Error(`Aluno ${usuarioId} não existe no mock`);
    }
    return aluno;
  }

  progressoAula(usuarioId: UsuarioId, aula: AulaCatalogo): ProgressoAula {
    const registro = this.aluno(usuarioId).aulas.get(aula.resumo.id);
    const situacao: SituacaoAula =
      registro === undefined ? "nao_iniciada" : registro.situacao;
    switch (aula.publicada.formato) {
      case "texto":
        return { formato: "texto", aulaId: aula.resumo.id, situacao };
      case "video":
        return {
          formato: "video",
          aulaId: aula.resumo.id,
          situacao,
          posicaoSegundos:
            registro === undefined ? 0 : registro.posicaoSegundos,
          fracaoAssistida:
            registro === undefined
              ? 0
              : Math.min(
                  1,
                  somaTrechos(registro.trechos) /
                    aula.publicada.video.duracaoSegundos,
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
    return {
      cursoId: curso.resumo.id,
      jornadaId: curso.resumo.jornadaId,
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

  /** Abrir a aula a marca como iniciada; quem já começou não volta atrás. */
  iniciar(usuarioId: UsuarioId, aula: AulaCatalogo, agora: Date): void {
    const aluno = this.aluno(usuarioId);
    const registro = aluno.aulas.get(aula.resumo.id);
    if (registro === undefined) {
      aluno.aulas.set(aula.resumo.id, {
        situacao: "em_andamento",
        atualizadaEm: agora,
        concluidaEm: null,
        posicaoSegundos: 0,
        trechos: [],
      });
    } else {
      registro.atualizadaEm = agora;
    }
  }

  concluirTexto(
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    agora: Date,
  ): readonly Certificado[] {
    this.iniciar(usuarioId, aula, agora);
    return this.#concluir(usuarioId, aula, agora);
  }

  registrarVideo(
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    duracaoSegundos: number,
    posicaoSegundos: number,
    trechos: readonly TrechoAssistido[],
    agora: Date,
  ): readonly Certificado[] {
    this.iniciar(usuarioId, aula, agora);
    const registro = this.aluno(usuarioId).aulas.get(aula.resumo.id);
    if (registro === undefined) return [];
    registro.trechos = juntarTrechos(
      registro.trechos,
      trechos,
      duracaoSegundos,
    );
    registro.posicaoSegundos = Math.min(posicaoSegundos, duracaoSegundos);
    const fracao = somaTrechos(registro.trechos) / duracaoSegundos;
    if (fracao >= FRACAO_VIDEO_PARA_CONCLUIR) {
      return this.#concluir(usuarioId, aula, agora);
    }
    return [];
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

  #empresa(empresaId: EmpresaId): EmpresaDemo {
    const empresa = empresasDemo.find((item) => item.id === empresaId);
    if (empresa === undefined) {
      throw new Error(`Empresa ${empresaId} não existe no mock`);
    }
    return empresa;
  }

  #concluir(
    usuarioId: UsuarioId,
    aula: AulaCatalogo,
    agora: Date,
  ): readonly Certificado[] {
    const aluno = this.aluno(usuarioId);
    const registro = aluno.aulas.get(aula.resumo.id);
    if (registro === undefined || registro.situacao === "concluida") return [];
    registro.situacao = "concluida";
    registro.concluidaEm = agora;
    registro.atualizadaEm = agora;
    return this.#emitirCertificados(aluno, aula.cursoId, agora);
  }

  #emitirCertificados(
    aluno: DadosAluno,
    cursoId: CursoId,
    agora: Date,
  ): readonly Certificado[] {
    const concluido = (curso: CursoCatalogo) =>
      curso.aulas.every(
        (aula) => aluno.aulas.get(aula.resumo.id)?.situacao === "concluida",
      );
    const curso = this.#catalogo.cursos.get(cursoId);
    if (curso === undefined || !concluido(curso)) return [];

    const emitidos: Certificado[] = [
      {
        tipo: "curso",
        id: this.#novoCertificadoId(),
        cursoId,
        emitidoEm: agora.toISOString(),
        codigoSelo: this.#novoSelo(agora),
      },
    ];
    const daJornada = this.cursosDaEmpresa(aluno.empresa.id).filter(
      (item) => item.resumo.jornadaId === curso.resumo.jornadaId,
    );
    if (daJornada.every(concluido)) {
      emitidos.push({
        tipo: "jornada",
        id: this.#novoCertificadoId(),
        jornadaId: curso.resumo.jornadaId,
        emitidoEm: agora.toISOString(),
        codigoSelo: this.#novoSelo(agora),
      });
    }
    aluno.certificados.push(...emitidos);
    return emitidos;
  }

  #novoCertificadoId() {
    this.#sequencia += 1;
    return certificadoIdSchema.parse(`certificado-${this.#sequencia}`);
  }

  #novoSelo(agora: Date): string {
    this.#sequencia += 1;
    const sufixo = String(this.#sequencia * 7919)
      .padStart(5, "0")
      .slice(-5);
    return `TRL-${agora.getFullYear()}-${sufixo}`;
  }

  /** A história de demonstração passa pelas mesmas ações do aluno. */
  #semear(usuario: UsuarioDemo): void {
    const empresa = this.#empresa(usuario.empresaId);
    const aluno: DadosAluno = {
      usuario,
      empresa,
      aulas: new Map(),
      certificados: [],
      reflexoes: [],
      metaSemanal: usuario.metaSemanal,
    };
    this.#alunos.set(usuario.id, aluno);
    const agora = Date.now();
    const aulaDaHistoria = (cursoSlug: string, posicao: number) => {
      const curso = this.#catalogo.cursos.get(
        cursoIdSchema.parse(`curso-${cursoSlug}`),
      );
      const aula = curso?.aulas[posicao];
      if (aula === undefined) {
        throw new Error(
          `História cita aula inexistente: ${cursoSlug}#${posicao}`,
        );
      }
      return aula;
    };

    for (const atividade of usuario.atividades) {
      const aula = aulaDaHistoria(atividade.cursoSlug, atividade.aula);
      const quando = new Date(agora - atividade.diasAtras * DIA_MS);
      switch (aula.publicada.formato) {
        case "texto":
          this.concluirTexto(usuario.id, aula, quando);
          break;
        case "video": {
          const duracao = aula.publicada.video.duracaoSegundos;
          const ate =
            atividade.fracaoVideo === null
              ? duracao
              : duracao * atividade.fracaoVideo;
          this.registrarVideo(
            usuario.id,
            aula,
            duracao,
            ate,
            [{ inicioSegundos: 0, fimSegundos: ate }],
            quando,
          );
          break;
        }
      }
    }

    for (const reflexao of usuario.reflexoes) {
      const aula = aulaDaHistoria(reflexao.cursoSlug, reflexao.aula);
      const pergunta = aula.publicada.blocos.find(
        (bloco) => bloco.tipo === "reflita",
      );
      if (pergunta === undefined || pergunta.tipo !== "reflita") {
        throw new Error(`Aula sem pergunta de reflexão: ${aula.resumo.id}`);
      }
      this.#sequencia += 1;
      aluno.reflexoes.push({
        id: reflexaoIdSchema.parse(`reflexao-${this.#sequencia}`),
        aulaId: aula.resumo.id,
        cursoId: aula.cursoId,
        pergunta: pergunta.pergunta,
        texto: reflexao.texto,
        enviadaEm: new Date(agora - reflexao.diasAtras * DIA_MS).toISOString(),
      });
    }
  }
}
