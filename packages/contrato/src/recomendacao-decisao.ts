import type { MinhaConfiguracao, Origem } from "./configuracao";
import type { AulaPublicada, JornadaComCursos } from "./conteudo";
import type { AulaId, CursoId, EventoDominioId } from "./ids";
import type { ConclusaoAula, MeuProgresso } from "./progresso";
import type {
  InicioAluno,
  OrdemCatalogo,
  OrigemRecomendacao,
  PerfilAluno,
  RecomendacaoCalculada,
  RegraRecomendacao,
  SinalRecebidoPayload,
} from "./recomendacao";

type Curso = Pick<JornadaComCursos["cursos"][number], "id" | "jornadaId">;
export interface JornadaElegivelParaRecomendacao {
  readonly jornada: Pick<JornadaComCursos["jornada"], "id" | "pilar">;
  readonly cursos: readonly Curso[];
}
type Obrigatorio = InicioAluno["obrigatorios"][number];
type Recomendado = InicioAluno["recomendados"][number];

export const origemDeProgressoNoInicio: Origem = {
  camada: "aluno",
  definidaPor: "progresso",
  textoVisivel: null,
};

export const recomendadosParaInicio = (recomendados: readonly Recomendado[]) =>
  recomendados.slice(0, 3);

const JANELA_REFLEXAO_MS = 10 * 24 * 60 * 60 * 1000;

export const aulasParaLembreteDeReflexao = (
  conclusoes: readonly ConclusaoAula[],
  aulasRefletidas: ReadonlySet<AulaId>,
  agora: Date,
) => {
  const instante = agora.getTime();
  return conclusoes
    .map(({ aulaId, concluidaEm }) => ({
      aulaId,
      quando: Date.parse(concluidaEm),
    }))
    .filter(
      ({ aulaId, quando }) =>
        quando <= instante &&
        instante - quando <= JANELA_REFLEXAO_MS &&
        !aulasRefletidas.has(aulaId),
    )
    .sort((a, b) => b.quando - a.quando || a.aulaId.localeCompare(b.aulaId))
    .map(({ aulaId }) => aulaId);
};

/** A mesma primeira frase de Aplique para mock e servidor. */
export const acaoDoApliquePublicado = (aula: AulaPublicada): string | null => {
  const aplique = aula.blocos.find((bloco) => bloco.tipo === "aplique");
  if (aplique === undefined) return null;
  const primeiro = aplique.conteudo.find((no) => no.tipo === "paragrafo");
  if (primeiro === undefined) return null;
  const texto = primeiro.trechos.map((trecho) => trecho.texto).join("");
  const frase = /^.+?[.!?](?=\s|$)/.exec(texto)?.[0];
  return frase === undefined ? texto : frase;
};

type AulaParaContinuacao = Pick<
  MeuProgresso["cursos"][number]["aulas"][number],
  "aulaId" | "situacao"
>;

export interface CursoParaContinuacao {
  readonly cursoId: CursoId;
  readonly ultimaAtividadeEm: MeuProgresso["cursos"][number]["ultimaAtividadeEm"];
  readonly aulas: readonly AulaParaContinuacao[];
}

export const selecionarContinuacaoDoInicio = (
  cursos: readonly CursoParaContinuacao[],
  cursosVisiveis: ReadonlySet<CursoId>,
): InicioAluno["continuar"] => {
  const recentes = cursos
    .flatMap((curso) =>
      cursosVisiveis.has(curso.cursoId) && curso.ultimaAtividadeEm !== null
        ? [{ curso, instante: Date.parse(curso.ultimaAtividadeEm) }]
        : [],
    )
    .sort(
      (a, b) =>
        b.instante - a.instante ||
        a.curso.cursoId.localeCompare(b.curso.cursoId),
    );

  for (const { curso } of recentes) {
    const atual = curso.aulas.find(
      ({ situacao }) => situacao === "em_andamento",
    );
    const proxima =
      atual === undefined
        ? curso.aulas.find(({ situacao }) => situacao === "nao_iniciada")
        : atual;
    if (proxima !== undefined)
      return {
        aulaId: proxima.aulaId,
        cursoId: curso.cursoId,
        origem: origemDeProgressoNoInicio,
      };
  }

  return null;
};

export interface SinalRegistrado {
  readonly id: EventoDominioId;
  readonly ocorridoEm: string;
  readonly payload: SinalRecebidoPayload;
}

// Configuração continua dona de alvos/camadas, validade e resolução de conflitos.
// Aqui recebemos somente sua decisão efetiva, já expandida para os cursos visíveis.
export interface AtribuicoesEfetivasDoAluno {
  readonly obrigatorios: readonly Obrigatorio[];
  readonly priorizados: readonly {
    readonly cursoId: CursoId;
    readonly prioridade: number;
    readonly origem: OrigemRecomendacao;
  }[];
}

export const atribuicoesParaRecomendacao = (
  configuracao: Pick<MinhaConfiguracao, "obrigatorios" | "prioridades">,
  cursos: readonly Curso[],
): AtribuicoesEfetivasDoAluno => {
  const origem = (textoVisivel: string | null): OrigemRecomendacao => ({
    tipo: "configuracao",
    textoVisivel,
  });
  return {
    obrigatorios: configuracao.obrigatorios.map(
      ({ objeto, prazoEm, textoVisivel }) => ({
        cursoId: objeto.cursoId,
        prazo: prazoEm,
        origem: origem(textoVisivel),
      }),
    ),
    priorizados: configuracao.prioridades.flatMap(
      ({ objeto, prioridade, textoVisivel }) =>
        cursos
          .filter(({ id, jornadaId }) =>
            objeto.tipo === "curso"
              ? id === objeto.cursoId
              : jornadaId === objeto.jornadaId,
          )
          .map(({ id }) => ({
            cursoId: id,
            prioridade,
            origem: origem(textoVisivel),
          })),
    ),
  };
};

interface EntradasOrdenacao {
  readonly jornadas: readonly JornadaElegivelParaRecomendacao[];
  readonly atribuicoes: AtribuicoesEfetivasDoAluno;
  readonly sinais: readonly SinalRegistrado[];
  readonly regras: readonly RegraRecomendacao[];
  readonly perfil: PerfilAluno | null;
  readonly concluidos: ReadonlySet<CursoId>;
  readonly iniciados: ReadonlySet<CursoId>;
  readonly agora: string;
}

const origemCatalogo: Origem = {
  camada: "padrao",
  definidaPor: "ordem do catálogo",
  textoVisivel: null,
};

const origemSinal = ({
  origem,
  textoVisivel,
}: SinalRecebidoPayload): Origem => ({
  camada: "aluno",
  definidaPor: origem.tipo === "bem-estar" ? "bem-estar" : "sinal externo",
  textoVisivel,
});

const identidadeDoSinal = ({ origem, sinal }: SinalRecebidoPayload) => {
  const emissor = origem.tipo === "bem-estar" ? origem.tipo : origem.chaveApiId;
  switch (sinal.tipo) {
    case "indicador":
      return JSON.stringify([
        origem.tipo,
        emissor,
        sinal.tipo,
        sinal.indicador,
      ]);
    case "prioridade":
      return JSON.stringify([origem.tipo, emissor, sinal.tipo, sinal.objeto]);
    case "obrigatorio":
      return JSON.stringify([origem.tipo, emissor, sinal.tipo, sinal.cursoId]);
    case "lembrete":
      return JSON.stringify([
        origem.tipo,
        emissor,
        sinal.tipo,
        sinal.executarEm,
      ]);
    case "contexto-tutor":
      return JSON.stringify([origem.tipo, emissor, sinal.tipo]);
    case "checkin-concluido":
      return JSON.stringify([
        origem.tipo,
        emissor,
        sinal.tipo,
        sinal.momento,
        sinal.jornadaId,
      ]);
    case "checkin":
      return JSON.stringify([origem.tipo, emissor, sinal.tipo, sinal.moduloId]);
  }
};

const sinaisVigentes = (sinais: readonly SinalRegistrado[], agora: string) => {
  const instante = Date.parse(agora);
  const ultimo = new Map<string, SinalRecebidoPayload>();
  const emOrdem = sinais
    .map(({ id, ocorridoEm, payload }) => ({
      id,
      quando: Date.parse(ocorridoEm),
      payload,
    }))
    .filter(({ quando }) => quando <= instante)
    .sort((a, b) => b.quando - a.quando || b.id.localeCompare(a.id));
  for (const { payload } of emOrdem) {
    // Conclusão de check-in é factual: não entra na priorização.
    if (payload.sinal.tipo === "checkin-concluido") continue;
    const identidade = identidadeDoSinal(payload);
    if (!ultimo.has(identidade)) ultimo.set(identidade, payload);
  }
  return [...ultimo.values()].filter(
    ({ validoAte }) => validoAte === null || Date.parse(validoAte) > instante,
  );
};

const incluiCondicao = (
  regra: RegraRecomendacao,
  sinais: readonly SinalRecebidoPayload[],
  perfil: PerfilAluno | null,
): SinalRecebidoPayload | "objetivo" | null => {
  const { condicao } = regra;
  if (condicao.tipo === "objetivo") {
    return perfil !== null && perfil.objetivos.includes(condicao.objetivo)
      ? "objetivo"
      : null;
  }
  if (condicao.requerLideranca && perfil?.lidera !== true) return null;
  const [sinal] = sinais.filter(
    ({ sinal }) =>
      sinal.tipo === "indicador" &&
      sinal.indicador === condicao.indicador &&
      sinal.nivel === condicao.nivel,
  );
  return sinal === undefined ? null : sinal;
};

export const decidirRecomendacao = ({
  jornadas,
  atribuicoes,
  sinais,
  regras,
  perfil,
  concluidos,
  iniciados,
  agora,
}: EntradasOrdenacao): {
  readonly obrigatorios: readonly Obrigatorio[];
  readonly recomendados: readonly Recomendado[];
  readonly ordem: OrdemCatalogo;
  readonly primeiraPrioridade: RecomendacaoCalculada | null;
} => {
  const todos = jornadas.flatMap(({ cursos }) => cursos);
  const cursos = new Map(todos.map((curso) => [curso.id, curso]));
  const ativos = sinaisVigentes(sinais, agora);
  const obrigatoriosPorCurso = new Map<CursoId, Obrigatorio>();
  const incluirObrigatorio = (item: Obrigatorio) => {
    if (
      cursos.has(item.cursoId) &&
      !concluidos.has(item.cursoId) &&
      !obrigatoriosPorCurso.has(item.cursoId)
    )
      obrigatoriosPorCurso.set(item.cursoId, item);
  };
  for (const item of atribuicoes.obrigatorios) incluirObrigatorio(item);
  for (const recebido of ativos) {
    if (recebido.sinal.tipo !== "obrigatorio") continue;
    incluirObrigatorio({
      cursoId: recebido.sinal.cursoId,
      prazo: recebido.sinal.prazo,
      origem: origemSinal(recebido),
    });
  }
  const obrigatorios = [...obrigatoriosPorCurso.values()].sort(
    (a, b) =>
      a.prazo.localeCompare(b.prazo) || a.cursoId.localeCompare(b.cursoId),
  );

  const ranqueados = new Map<CursoId, OrigemRecomendacao>();
  for (const item of obrigatorios) ranqueados.set(item.cursoId, item.origem);
  const adicionar = (curso: Curso, origem: OrigemRecomendacao) => {
    if (!concluidos.has(curso.id) && !ranqueados.has(curso.id)) {
      ranqueados.set(curso.id, origem);
    }
  };

  const prioridades = [...atribuicoes.priorizados];
  for (const recebido of ativos) {
    const { sinal } = recebido;
    if (sinal.tipo !== "prioridade") continue;
    const { objeto } = sinal;
    const correspondentes = todos.filter((curso) =>
      objeto.tipo === "curso"
        ? curso.id === objeto.cursoId
        : curso.jornadaId === objeto.jornadaId,
    );
    for (const curso of correspondentes) {
      prioridades.push({
        cursoId: curso.id,
        prioridade: sinal.prioridade,
        origem: origemSinal(recebido),
      });
    }
  }
  for (const item of prioridades.sort((a, b) => b.prioridade - a.prioridade)) {
    const curso = cursos.get(item.cursoId);
    if (curso !== undefined) adicionar(curso, item.origem);
  }

  const ordenadas = [...regras].sort(
    (a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id),
  );
  for (const soSinais of [true, false]) {
    for (const regra of ordenadas) {
      if ((regra.condicao.tipo === "indicador") !== soSinais) continue;
      const origem = incluiCondicao(regra, ativos, perfil);
      if (origem === null) continue;
      const { alvo } = regra;
      const [curso] = todos.filter(
        (item) =>
          !concluidos.has(item.id) &&
          !iniciados.has(item.id) &&
          !ranqueados.has(item.id) &&
          (alvo.tipo === "curso"
            ? item.id === alvo.cursoId
            : jornadas.some(
                ({ jornada }) =>
                  jornada.id === item.jornadaId && jornada.pilar === alvo.pilar,
              )),
      );
      if (curso === undefined) continue;
      adicionar(curso, {
        camada: "aluno",
        definidaPor: `regra de recomendação: ${regra.id}`,
        // A regra pode nomear um tema; nunca publica o indicador ou a chave.
        textoVisivel:
          origem === "objetivo"
            ? regra.textoVisivel
            : origem.textoVisivel === null
              ? regra.textoVisivel
              : origem.textoVisivel,
      });
    }
  }

  const recomendados: Recomendado[] = [];
  const ordem: OrdemCatalogo["cursos"][number][] = [];
  let primeiraPrioridade: RecomendacaoCalculada | null = null;
  for (const [cursoId, origem] of ranqueados) {
    const curso = cursos.get(cursoId);
    if (curso === undefined) continue;
    ordem.push({ cursoId, origem });
    if (primeiraPrioridade === null)
      primeiraPrioridade = {
        cursoId,
        jornadaId: curso.jornadaId,
        origem,
      };
    if (
      !obrigatoriosPorCurso.has(cursoId) &&
      !iniciados.has(cursoId) &&
      origem.textoVisivel !== null
    )
      recomendados.push({ cursoId, motivo: origem.textoVisivel, origem });
  }
  for (const curso of todos) {
    if (!ranqueados.has(curso.id))
      ordem.push({
        cursoId: curso.id,
        origem: origemCatalogo,
      });
  }
  return {
    obrigatorios,
    recomendados,
    ordem: { cursos: ordem },
    primeiraPrioridade,
  };
};
