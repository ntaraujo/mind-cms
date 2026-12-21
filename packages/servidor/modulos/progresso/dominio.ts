import type { AulaId, CursoId, TrechoAssistido } from "@mind/contrato";

export const situacaoCursos = (
  matriculas: readonly {
    readonly cursoId: CursoId;
    readonly concluidaEm: Date | null;
  }[],
) => ({
  iniciados: matriculas.map(({ cursoId }) => cursoId),
  concluidos: matriculas.flatMap(({ cursoId, concluidaEm }) =>
    concluidaEm === null ? [] : [cursoId],
  ),
});

export const aulasComReflexao = (
  reflexoes: readonly { readonly aulaId: AulaId }[],
) => [...new Set(reflexoes.map(({ aulaId }) => aulaId))];

export const consolidarTrechos = (
  anteriores: readonly TrechoAssistido[],
  novos: readonly TrechoAssistido[],
  duracaoSegundos: number,
) => {
  const ordenados = [...anteriores, ...novos]
    .map(({ inicioSegundos, fimSegundos }) => ({
      inicioSegundos: Math.min(inicioSegundos, duracaoSegundos),
      fimSegundos: Math.min(fimSegundos, duracaoSegundos),
    }))
    .filter(({ inicioSegundos, fimSegundos }) => fimSegundos > inicioSegundos)
    .sort((a, b) => a.inicioSegundos - b.inicioSegundos);
  const resultado: TrechoAssistido[] = [];
  for (const trecho of ordenados) {
    const anterior = resultado.at(-1);
    if (
      anterior !== undefined &&
      trecho.inicioSegundos <= anterior.fimSegundos
    ) {
      anterior.fimSegundos = Math.max(anterior.fimSegundos, trecho.fimSegundos);
    } else {
      resultado.push(trecho);
    }
  }
  return resultado;
};

export const segundosAssistidos = (trechos: readonly TrechoAssistido[]) =>
  trechos.reduce(
    (total, trecho) => total + trecho.fimSegundos - trecho.inicioSegundos,
    0,
  );

export const projetarSemana = (
  agora: Date,
  meta: {
    readonly aulasPorSemana: number;
    readonly origem: "padrao" | "aluno";
  },
  conclusoes: readonly Date[],
) => {
  const dia = 86_400_000;
  const meiaNoite = Date.UTC(
    agora.getUTCFullYear(),
    agora.getUTCMonth(),
    agora.getUTCDate(),
  );
  const segunda = meiaNoite - ((agora.getUTCDay() + 6) % 7) * dia;
  const dias = Array.from({ length: 7 }, (_, indice) => {
    const inicio = segunda + indice * dia;
    return {
      data: new Date(inicio).toISOString().slice(0, 10),
      aulasConcluidas: conclusoes.filter((conclusao) => {
        const instante = conclusao.getTime();
        return instante >= inicio && instante < inicio + dia;
      }).length,
    };
  });
  return {
    ...meta,
    semana: {
      inicio: new Date(segunda).toISOString().slice(0, 10),
      dias,
      aulasConcluidas: dias.reduce(
        (total, item) => total + item.aulasConcluidas,
        0,
      ),
    },
  };
};
