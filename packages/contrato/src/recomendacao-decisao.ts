import type {
  CursoId,
  EventoDominioId,
  InicioAluno,
  JornadaId,
  OrdemCatalogo,
  Origem,
  PerfilAluno,
  Pilar,
  RecomendacaoCalculada,
  RegraRecomendacao,
  SinalRecebidoPayload,
  TrilhaSugerida,
} from "./index";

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
  const recentes = new Map<string, SinalRecomendacao>();
  const ordenados = [...dados.sinais]
    .filter(({ ocorridoEm }) => Date.parse(ocorridoEm) <= instante)
    .sort(
      (a, b) =>
        b.ocorridoEm.localeCompare(a.ocorridoEm) || b.id.localeCompare(a.id),
    );
  for (const sinal of ordenados) {
    const chave = chaveSinal(sinal.payload);
    if (!recentes.has(chave)) recentes.set(chave, sinal);
  }
  return [...recentes.values()].filter(
    ({ payload }) =>
      payload.validoAte === null || Date.parse(payload.validoAte) > instante,
  );
};

const origemSinal = (sinal: SinalRecebidoPayload): Origem => ({
  camada: "aluno",
  definidaPor: "recomendação",
  textoVisivel: sinal.textoVisivel,
});

export const decidirRecomendacao = (dados: DadosRecomendacao) => {
  const sinais = sinaisVigentes(dados);
  const cursos = new Map(dados.cursos.map((curso) => [curso.cursoId, curso]));
  const obrigatorios = new Map<
    CursoId,
    {
      readonly item: InicioAluno["obrigatorios"][number];
      readonly proveniencia: RecomendacaoCalculada["proveniencia"];
      readonly origemSinal: SinalRecebidoPayload["origem"] | null;
    }
  >();
  const incluirObrigatorio = (
    item: InicioAluno["obrigatorios"][number],
    proveniencia: RecomendacaoCalculada["proveniencia"],
    origemSinal: SinalRecebidoPayload["origem"] | null,
  ) => {
    if (
      cursos.has(item.cursoId) &&
      !dados.concluidos.has(item.cursoId) &&
      !obrigatorios.has(item.cursoId)
    )
      obrigatorios.set(item.cursoId, { item, proveniencia, origemSinal });
  };
  for (const item of dados.obrigatorios)
    incluirObrigatorio(item, { tipo: "atribuicao" }, null);
  for (const { id, payload } of sinais) {
    if (payload.sinal.tipo === "obrigatorio")
      incluirObrigatorio(
        {
          cursoId: payload.sinal.cursoId,
          prazo: payload.sinal.prazo,
          origem: origemSinal(payload),
        },
        { tipo: "sinal", sinalId: id, regraId: null },
        payload.origem,
      );
  }
  const obrigatoriosOrdenados = [...obrigatorios.values()].sort(
    (a, b) =>
      a.item.prazo.localeCompare(b.item.prazo) ||
      a.item.cursoId.localeCompare(b.item.cursoId),
  );
  const listaObrigatorios = obrigatoriosOrdenados.map(({ item }) => item);
  const ordem = new Map<
    CursoId,
    {
      readonly origem: Origem;
      readonly proveniencia: RecomendacaoCalculada["proveniencia"];
      readonly origemSinal: SinalRecebidoPayload["origem"] | null;
      readonly faixa: string;
    }
  >(
    obrigatoriosOrdenados.map(({ item, proveniencia, origemSinal }) => [
      item.cursoId,
      {
        origem: item.origem,
        proveniencia,
        origemSinal,
        faixa: `obrigatorio:${item.prazo}`,
      },
    ]),
  );
  const prioridades: (DadosRecomendacao["prioridades"][number] & {
    readonly proveniencia: RecomendacaoCalculada["proveniencia"];
    readonly origemSinal: SinalRecebidoPayload["origem"] | null;
  })[] = dados.prioridades.map((item) => ({
    ...item,
    proveniencia: {
      tipo: "atribuicao",
    } satisfies RecomendacaoCalculada["proveniencia"],
    origemSinal: null,
  }));
  for (const { id, payload } of sinais) {
    if (payload.sinal.tipo !== "prioridade") continue;
    const prioridade = payload.sinal;
    for (const curso of dados.cursos) {
      if (
        prioridade.objeto.tipo === "curso"
          ? prioridade.objeto.cursoId === curso.cursoId
          : prioridade.objeto.jornadaId === curso.jornadaId
      )
        prioridades.push({
          cursoId: curso.cursoId,
          prioridade: prioridade.prioridade,
          origem: origemSinal(payload),
          proveniencia: { tipo: "sinal", sinalId: id, regraId: null },
          origemSinal: payload.origem,
        });
    }
  }
  for (const item of prioridades.sort((a, b) => b.prioridade - a.prioridade)) {
    if (
      cursos.has(item.cursoId) &&
      !dados.concluidos.has(item.cursoId) &&
      !ordem.has(item.cursoId)
    )
      ordem.set(item.cursoId, {
        origem: item.origem,
        proveniencia: item.proveniencia,
        origemSinal: item.origemSinal,
        faixa: `prioridade:${item.prioridade}`,
      });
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
                item.payload.sinal.tipo === "indicador" &&
                item.payload.sinal.indicador === condicao.indicador &&
                item.payload.sinal.nivel === condicao.nivel,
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
        origem: {
          camada: "aluno",
          definidaPor:
            sinal === undefined
              ? `regra de recomendação: ${regra.id}`
              : "recomendação",
          textoVisivel:
            sinal === undefined
              ? regra.textoVisivel
              : sinal.payload.textoVisivel,
        },
        proveniencia:
          sinal === undefined
            ? { tipo: "regra", regraId: regra.id }
            : { tipo: "sinal", sinalId: sinal.id, regraId: regra.id },
        origemSinal: sinal === undefined ? null : sinal.payload.origem,
        faixa: `regra:${tipo}:${regra.ordem}`,
      });
    }
  }
  const ranqueados = [...ordem].map(
    ([cursoId, { origem, proveniencia, origemSinal, faixa }]) => ({
      cursoId,
      origem,
      proveniencia,
      origemSinal,
      faixa,
    }),
  );
  const recomendados = ranqueados.flatMap(({ cursoId, origem }) =>
    obrigatorios.has(cursoId) || dados.iniciados.has(cursoId)
      ? []
      : [{ cursoId, origem, motivo: origem.textoVisivel }],
  );
  const origemPadrao: Origem = {
    camada: "padrao",
    definidaPor: "ordem do catálogo",
    textoVisivel: null,
  };
  const itensCatalogo = [
    ...ranqueados.map(({ cursoId, origem, faixa }) => ({
      cursoId,
      origem,
      faixa,
    })),
    ...dados.cursos
      .filter(({ cursoId }) => !ordem.has(cursoId))
      .map(({ cursoId }) => ({
        cursoId,
        origem: origemPadrao,
        faixa: "catalogo",
      })),
  ];
  const grupos: { chave: string; cursos: CursoId[] }[] = [];
  for (const item of itensCatalogo) {
    const anterior = grupos.at(-1);
    if (anterior === undefined || anterior.chave !== item.faixa)
      grupos.push({ chave: item.faixa, cursos: [item.cursoId] });
    else anterior.cursos.push(item.cursoId);
  }
  const catalogo: OrdemCatalogo = {
    faixas: grupos.map(({ cursos }) => cursos),
    origens: itensCatalogo.map(({ cursoId, origem }) => ({ cursoId, origem })),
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
          proveniencia: primeira.proveniencia,
          proveniencias: ranqueados.map(({ cursoId, proveniencia }) => ({
            cursoId,
            proveniencia,
          })),
        };
  return {
    obrigatorios: listaObrigatorios,
    recomendados,
    catalogo,
    prioridade,
    provenienciasAtuais: ranqueados.map(
      ({ cursoId, proveniencia, origemSinal }) => ({
        cursoId,
        proveniencia,
        origemSinal,
      }),
    ),
  };
};

export const selecionarTrilhaParaPerfil = (
  perfil: PerfilAluno,
  regras: readonly RegraRecomendacao[],
  cursos: readonly CursoRecomendacao[],
) => {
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
        sugestao: {
          cursoId: curso.cursoId,
          jornadaId: curso.jornadaId,
          motivo: regra.textoVisivel,
          origem: {
            camada: "aluno",
            definidaPor: `regra de recomendação: ${regra.id}`,
            textoVisivel: regra.textoVisivel,
          },
        } satisfies TrilhaSugerida,
        objetivoAplicado: regra.condicao.objetivo,
        pilar: curso.pilar,
      };
  }
  return null;
};
