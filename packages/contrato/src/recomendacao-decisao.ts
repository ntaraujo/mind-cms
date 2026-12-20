import type { Origem } from "./configuracao";
import type { Pilar } from "./conteudo";
import type { CursoId, EventoDominioId, JornadaId } from "./ids";
import type {
  InicioAluno,
  OrdemCatalogo,
  PerfilAluno,
  RegraRecomendacao,
  SinalRecebidoPayload,
  TrilhaSugerida,
} from "./recomendacao";

export interface CursoRecomendacao {
  readonly cursoId: CursoId;
  readonly jornadaId: JornadaId;
  readonly pilar: Pilar;
}

export interface SinalRecomendacao {
  readonly id: EventoDominioId;
  readonly ocorridoEm: string;
  readonly payload: SinalRecebidoPayload;
}

export interface DadosRecomendacao {
  readonly cursos: readonly CursoRecomendacao[];
  readonly obrigatorios: InicioAluno["obrigatorios"];
  readonly prioridades: readonly {
    readonly cursoId: CursoId;
    readonly prioridade: number;
    readonly origem: Origem;
  }[];
  readonly regras: readonly RegraRecomendacao[];
  readonly sinais: readonly SinalRecomendacao[];
  readonly perfil: PerfilAluno | null;
  readonly iniciados: ReadonlySet<CursoId>;
  readonly concluidos: ReadonlySet<CursoId>;
  readonly agora: string;
}

const chaveSinal = (payload: SinalRecebidoPayload) => {
  const origem =
    payload.origem.tipo === "integracao"
      ? [payload.origem.tipo, payload.origem.chaveApiId]
      : [payload.origem.tipo];
  const sinal = payload.sinal;
  switch (sinal.tipo) {
    case "indicador":
      return JSON.stringify([origem, sinal.tipo, sinal.indicador]);
    case "prioridade":
      return JSON.stringify([origem, sinal.tipo, sinal.objeto]);
    case "obrigatorio":
      return JSON.stringify([origem, sinal.tipo, sinal.cursoId]);
    case "lembrete":
      return JSON.stringify([origem, sinal.tipo, sinal.executarEm]);
    case "contexto-tutor":
      return JSON.stringify([origem, sinal.tipo]);
    case "checkin":
      return JSON.stringify([origem, sinal.tipo, sinal.moduloId]);
  }
};

const sinaisVigentes = (dados: DadosRecomendacao) => {
  const instante = Date.parse(dados.agora);
  const recentes = new Map<string, SinalRecebidoPayload>();
  const ordenados = [...dados.sinais]
    .filter(({ ocorridoEm }) => Date.parse(ocorridoEm) <= instante)
    .sort(
      (a, b) =>
        b.ocorridoEm.localeCompare(a.ocorridoEm) || b.id.localeCompare(a.id),
    );
  for (const { payload } of ordenados) {
    const chave = chaveSinal(payload);
    if (!recentes.has(chave)) recentes.set(chave, payload);
  }
  return [...recentes.values()].filter(
    ({ validoAte }) => validoAte === null || Date.parse(validoAte) > instante,
  );
};

const origemSinal = (sinal: SinalRecebidoPayload): Origem => ({
  camada: "aluno",
  definidaPor: sinal.origem.tipo === "bem-estar" ? "bem-estar" : "integração",
  textoVisivel: sinal.textoVisivel,
});

export const decidirRecomendacao = (dados: DadosRecomendacao) => {
  const sinais = sinaisVigentes(dados);
  const cursos = new Map(dados.cursos.map((curso) => [curso.cursoId, curso]));
  const obrigatorios = new Map<CursoId, InicioAluno["obrigatorios"][number]>();
  const incluirObrigatorio = (item: InicioAluno["obrigatorios"][number]) => {
    if (
      cursos.has(item.cursoId) &&
      !dados.concluidos.has(item.cursoId) &&
      !obrigatorios.has(item.cursoId)
    )
      obrigatorios.set(item.cursoId, item);
  };
  for (const item of dados.obrigatorios) incluirObrigatorio(item);
  for (const sinal of sinais) {
    if (sinal.sinal.tipo === "obrigatorio")
      incluirObrigatorio({
        cursoId: sinal.sinal.cursoId,
        prazo: sinal.sinal.prazo,
        origem: origemSinal(sinal),
      });
  }
  const listaObrigatorios = [...obrigatorios.values()].sort(
    (a, b) =>
      a.prazo.localeCompare(b.prazo) || a.cursoId.localeCompare(b.cursoId),
  );
  const ordem = new Map<CursoId, Origem>(
    listaObrigatorios.map((item) => [item.cursoId, item.origem]),
  );
  const prioridades = [...dados.prioridades];
  for (const sinal of sinais) {
    if (sinal.sinal.tipo !== "prioridade") continue;
    const prioridade = sinal.sinal;
    for (const curso of dados.cursos) {
      if (
        prioridade.objeto.tipo === "curso"
          ? prioridade.objeto.cursoId === curso.cursoId
          : prioridade.objeto.jornadaId === curso.jornadaId
      )
        prioridades.push({
          cursoId: curso.cursoId,
          prioridade: prioridade.prioridade,
          origem: origemSinal(sinal),
        });
    }
  }
  for (const item of prioridades.sort((a, b) => b.prioridade - a.prioridade)) {
    if (
      cursos.has(item.cursoId) &&
      !dados.concluidos.has(item.cursoId) &&
      !ordem.has(item.cursoId)
    )
      ordem.set(item.cursoId, item.origem);
  }
  const regras = [...dados.regras].sort(
    (a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id),
  );
  for (const tipo of ["indicador", "objetivo"] as const) {
    for (const regra of regras) {
      const condicao = regra.condicao;
      if (condicao.tipo !== tipo) continue;
      const sinal =
        condicao.tipo === "indicador"
          ? sinais.find(
              (item) =>
                item.sinal.tipo === "indicador" &&
                item.sinal.indicador === condicao.indicador &&
                item.sinal.nivel === condicao.nivel,
            )
          : undefined;
      const corresponde =
        condicao.tipo === "objetivo"
          ? dados.perfil !== null &&
            dados.perfil.objetivos.includes(condicao.objetivo)
          : sinal !== undefined &&
            (!condicao.requerLideranca || dados.perfil?.lidera === true);
      if (!corresponde) continue;
      const curso = dados.cursos.find(
        (item) =>
          !dados.concluidos.has(item.cursoId) &&
          !dados.iniciados.has(item.cursoId) &&
          !ordem.has(item.cursoId) &&
          (regra.alvo.tipo === "curso"
            ? regra.alvo.cursoId === item.cursoId
            : regra.alvo.pilar === item.pilar),
      );
      if (curso === undefined) continue;
      ordem.set(curso.cursoId, {
        camada: "aluno",
        definidaPor: `regra de recomendação: ${regra.id}`,
        textoVisivel:
          sinal === undefined || sinal.textoVisivel === null
            ? regra.textoVisivel
            : sinal.textoVisivel,
      });
    }
  }
  const ranqueados = [...ordem].map(([cursoId, origem]) => ({
    cursoId,
    origem,
  }));
  const recomendados = ranqueados.flatMap(({ cursoId, origem }) =>
    obrigatorios.has(cursoId) ||
    dados.iniciados.has(cursoId) ||
    origem.textoVisivel === null
      ? []
      : [{ cursoId, origem, motivo: origem.textoVisivel }],
  );
  const origemPadrao: Origem = {
    camada: "padrao",
    definidaPor: "ordem do catálogo",
    textoVisivel: null,
  };
  const catalogo: OrdemCatalogo = {
    cursos: [
      ...ranqueados,
      ...dados.cursos
        .filter(({ cursoId }) => !ordem.has(cursoId))
        .map(({ cursoId }) => ({ cursoId, origem: origemPadrao })),
    ],
  };
  const [primeira] = ranqueados;
  const curso =
    primeira === undefined ? undefined : cursos.get(primeira.cursoId);
  const prioridade =
    primeira === undefined || curso === undefined
      ? null
      : {
          cursoId: curso.cursoId,
          jornadaId: curso.jornadaId,
          origem: primeira.origem,
        };
  return {
    obrigatorios: listaObrigatorios,
    recomendados,
    catalogo,
    prioridade,
  };
};

export const selecionarTrilhaParaPerfil = (
  perfil: PerfilAluno,
  regras: readonly RegraRecomendacao[],
  cursos: readonly CursoRecomendacao[],
): TrilhaSugerida | null => {
  const ordenadas = [...regras].sort(
    (a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id),
  );
  for (const regra of ordenadas) {
    if (
      regra.condicao.tipo !== "objetivo" ||
      !perfil.objetivos.includes(regra.condicao.objetivo)
    )
      continue;
    const curso = cursos.find((item) =>
      regra.alvo.tipo === "curso"
        ? regra.alvo.cursoId === item.cursoId
        : regra.alvo.pilar === item.pilar,
    );
    if (curso !== undefined)
      return {
        cursoId: curso.cursoId,
        jornadaId: curso.jornadaId,
        motivo: regra.textoVisivel,
        origem: {
          camada: "aluno",
          definidaPor: `regra de recomendação: ${regra.id}`,
          textoVisivel: regra.textoVisivel,
        },
      };
  }
  const pilarDoTema = {
    "pressao-e-decisao": "flow",
    "foco-e-energia": "flow",
    "sentido-no-trabalho": "focus",
    "conversas-e-conflito": "flow",
    "time-e-confianca": "mastery",
  } satisfies Record<NonNullable<PerfilAluno["tema"]>, Pilar>;
  const tema = perfil.tema;
  const cursoDoTema =
    tema === null
      ? undefined
      : cursos.find((item) => item.pilar === pilarDoTema[tema]);
  const [primeiro] = cursos;
  const curso = cursoDoTema === undefined ? primeiro : cursoDoTema;
  if (curso === undefined) return null;
  const motivo = `Um bom começo na jornada ${curso.pilar}.`;
  return {
    cursoId: curso.cursoId,
    jornadaId: curso.jornadaId,
    motivo,
    origem: {
      camada: "padrao",
      definidaPor: "ordem do catálogo",
      textoVisivel: motivo,
    },
  };
};
