import {
  empresaIdSchema,
  jornadaIdSchema,
  minimoRespondentesBemEstar,
  pilarSchema,
  usuarioIdSchema,
  type AgregadosBemEstar,
  type EmpresaId,
  type FiltroAgregadosBemEstar,
  type JornadaId,
  type Pilar,
  type QuestionarioBemEstar,
  type UsuarioId,
} from "@mind/contrato";

/** Observações internas de Bem-estar, sem o texto do aluno nem respostas avulsas. */
export interface ObservacaoBemEstarMock {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
  readonly jornadaId: JornadaId | null;
  readonly em: string;
  readonly resultadoPorPilar: Readonly<Record<Pilar, number>>;
}

interface ObservacaoTemaMock {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
  readonly jornadaId: JornadaId;
  readonly em: string;
  readonly tema: string;
}

/**
 * História fictícia do módulo: seis pessoas em Flow e três em Mastery.
 * Os temas representam classificações prontas, sem texto de origem.
 */
export const semearAgregadosBemEstarMock = (agora: Date) => {
  const em = new Date(agora.getTime() - 3 * 86_400_000).toISOString();
  const observacoes: ObservacaoBemEstarMock[] = [];
  const temas: ObservacaoTemaMock[] = [];
  const grupos = [
    { empresa: "empresa-lumen", jornada: "jornada-flow", total: 6 },
    { empresa: "empresa-ponte", jornada: "jornada-mastery", total: 3 },
  ];
  for (const { empresa, jornada, total } of grupos) {
    const empresaId = empresaIdSchema.parse(empresa);
    const jornadaId = jornadaIdSchema.parse(jornada);
    for (let i = 0; i < total; i += 1) {
      const usuarioId = usuarioIdSchema.parse(
        `historico-bem-estar-${empresa}-${i}`,
      );
      const grupo = { empresaId, jornadaId, usuarioId, em };
      observacoes.push({
        ...grupo,
        resultadoPorPilar: {
          flow: 2 + (i % 4),
          focus: 1 + (i % 5),
          mastery: 3 + (i % 3),
        },
      });
      if (i < 5) temas.push({ ...grupo, tema: "Foco e energia" });
      if (i < 3) temas.push({ ...grupo, tema: "Conversas e conflitos" });
    }
  }
  return { observacoes, temas };
};

export const agregarBemEstarMock = (
  empresaId: EmpresaId,
  { inicio, fim, jornadaId }: FiltroAgregadosBemEstar,
  observacoes: readonly ObservacaoBemEstarMock[],
  temas: readonly ObservacaoTemaMock[],
  questionario: QuestionarioBemEstar,
): AgregadosBemEstar => {
  const desde = Date.parse(inicio);
  const ate = Date.parse(fim);
  const noRecorte = (item: {
    readonly empresaId: EmpresaId;
    readonly jornadaId: JornadaId | null;
    readonly em: string;
  }) => {
    const em = Date.parse(item.em);
    return (
      item.empresaId === empresaId &&
      (jornadaId === null || item.jornadaId === jornadaId) &&
      em >= desde &&
      em <= ate
    );
  };

  // Uma pessoa conta uma vez; o retrato mais recente no período é o que vale.
  const porPessoa = new Map<UsuarioId, ObservacaoBemEstarMock>();
  for (const item of observacoes) {
    if (!noRecorte(item)) continue;
    const anterior = porPessoa.get(item.usuarioId);
    if (
      anterior === undefined ||
      Date.parse(anterior.em) <= Date.parse(item.em)
    ) {
      porPessoa.set(item.usuarioId, item);
    }
  }
  const respondentes = porPessoa.size;
  // A escala de cada pilar vem das perguntas que o medem; um pilar sem
  // pergunta no questionário não tem escala e não entra no pulso.
  const pulso = pilarSchema.options.flatMap((pilar) => {
    const escalas = questionario.perguntas
      .filter((pergunta) => pergunta.pilar === pilar)
      .map(({ escala }) => escala);
    if (escalas.length === 0) return [];
    return [
      {
        pilar,
        media:
          respondentes < minimoRespondentesBemEstar
            ? null
            : [...porPessoa.values()].reduce(
                (soma, item) => soma + item.resultadoPorPilar[pilar],
                0,
              ) / respondentes,
        respondentes,
        escala: {
          minimo: Math.min(...escalas.map(({ minimo }) => minimo)),
          maximo: Math.max(...escalas.map(({ maximo }) => maximo)),
        },
      },
    ];
  });

  const pessoasPorTema = new Map<string, Set<UsuarioId>>();
  for (const item of temas) {
    if (!noRecorte(item)) continue;
    const pessoas = pessoasPorTema.get(item.tema);
    if (pessoas === undefined) {
      pessoasPorTema.set(item.tema, new Set([item.usuarioId]));
    } else {
      pessoas.add(item.usuarioId);
    }
  }
  return {
    pulso,
    temas: [...pessoasPorTema]
      .filter(([, pessoas]) => pessoas.size >= minimoRespondentesBemEstar)
      .map(([tema, pessoas]) => ({ tema, pessoas: pessoas.size }))
      .sort(
        (a, b) =>
          b.pessoas - a.pessoas || a.tema.localeCompare(b.tema, "pt-BR"),
      ),
  };
};
