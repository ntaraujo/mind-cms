import type {
  PerfilAluno,
  Pilar,
  TemaDesafio,
  TrilhaSugerida,
} from "@mind/contrato";

import type { Catalogo, CursoCatalogo } from "./dados/catalogo";
import { regrasRecomendacao } from "./dados/contas";

/**
 * A lista fechada de temas, com os radicais que encaixam a resposta aberta
 * em cada um. A regra é dado e auditável; empate fica com o primeiro.
 */
const sinaisPorTema: readonly [TemaDesafio, readonly string[]][] = [
  [
    "pressao-e-decisao",
    ["decid", "decis", "pressa", "prazo", "urgen", "escolh", "incert"],
  ],
  [
    "foco-e-energia",
    [
      "foco",
      "focar",
      "distra",
      "interr",
      "cansa",
      "energi",
      "burno",
      "esgot",
      "sobrec",
      "ansie",
      "reuni",
    ],
  ],
  [
    "sentido-no-trabalho",
    ["sentid", "propo", "motiv", "signif", "desan", "valor"],
  ],
  [
    "conversas-e-conflito",
    ["conver", "confli", "discor", "dific", "brig", "tensa"],
  ],
  [
    "time-e-confianca",
    ["time", "equip", "confi", "segur", "lider", "feedb", "colab"],
  ],
];

/** O pilar que cada tema puxa quando os objetivos não decidem. */
const pilarDoTema: Readonly<Record<TemaDesafio, Pilar>> = {
  "pressao-e-decisao": "flow",
  "foco-e-energia": "flow",
  "conversas-e-conflito": "flow",
  "sentido-no-trabalho": "focus",
  "time-e-confianca": "mastery",
};

export const rotuloDoTema: Readonly<Record<TemaDesafio, string>> = {
  "pressao-e-decisao": "pressão e decisões",
  "foco-e-energia": "foco e energia",
  "sentido-no-trabalho": "sentido no trabalho",
  "conversas-e-conflito": "conversas e conflitos",
  "time-e-confianca": "confiança no time",
};

const palavras = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((palavra) => palavra.length >= 4);

/** Encaixa a resposta aberta (já mascarada) num tema da lista, ou em nenhum. */
export const classificarDesafio = (texto: string): TemaDesafio | null => {
  const termos = palavras(texto);
  let melhor: TemaDesafio | null = null;
  let maiorContagem = 0;
  for (const [tema, sinais] of sinaisPorTema) {
    const contagem = termos.filter((termo) =>
      sinais.some((sinal) => termo.startsWith(sinal)),
    ).length;
    if (contagem > maiorContagem) {
      melhor = tema;
      maiorContagem = contagem;
    }
  }
  return melhor;
};

/**
 * A trilha sugerida pelo perfil: a primeira regra cujo objetivo a pessoa
 * marcou e cujo curso está no pacote; sem regra, o tema puxa a jornada; sem
 * tema, o primeiro curso do pacote. O porquê cita as respostas.
 */
export const sugerirTrilha = (
  perfil: PerfilAluno,
  visiveis: readonly CursoCatalogo[],
  catalogo: Catalogo,
): TrilhaSugerida => {
  const doTema =
    perfil.tema === null
      ? ""
      : ` E você contou que vive agora um desafio de ${rotuloDoTema[perfil.tema]}.`;
  const origem = (motivo: string): TrilhaSugerida["origem"] => ({
    camada: "aluno",
    definidaPor: "perfil inicial",
    textoVisivel: motivo,
  });

  for (const regra of regrasRecomendacao) {
    if (!perfil.objetivos.includes(regra.objetivo)) continue;
    const curso = visiveis.find((item) => item.slug === regra.cursoSlug);
    if (curso === undefined) continue;
    const motivo = `${regra.motivo}${doTema}`;
    return {
      jornadaId: curso.base.jornadaId,
      cursoId: curso.base.id,
      motivo,
      origem: origem(motivo),
    };
  }

  const pilar = perfil.tema === null ? null : pilarDoTema[perfil.tema];
  const daJornada =
    pilar === null
      ? undefined
      : visiveis.find((curso) =>
          catalogo.jornadas.some(
            (jornada) =>
              jornada.id === curso.base.jornadaId && jornada.pilar === pilar,
          ),
        );
  const [primeiro] = visiveis;
  const curso = daJornada === undefined ? primeiro : daJornada;
  if (curso === undefined) {
    throw new Error("A empresa não tem nenhum curso no pacote");
  }
  const jornada = catalogo.jornadas.find(
    (item) => item.id === curso.base.jornadaId,
  );
  if (jornada === undefined) {
    throw new Error(`Curso ${curso.base.id} aponta para jornada inexistente`);
  }
  const motivo = `Um bom começo na jornada ${jornada.nome} · ${jornada.tema}.${doTema}`;
  return {
    jornadaId: curso.base.jornadaId,
    cursoId: curso.base.id,
    motivo,
    origem: origem(motivo),
  };
};
