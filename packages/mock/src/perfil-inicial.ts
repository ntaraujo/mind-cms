import {
  aplicarMascaramento,
  errosBase,
  type ObjetivoAluno,
  type PerfilAluno,
  type PerfilInicial,
  type Pilar,
  type ResponderPerfilInicial,
  type ResultadoPerfilInicial,
  type TemaDesafio,
  type TrilhaSugerida,
  type UsuarioId,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";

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

const rotuloDoTema: Readonly<Record<TemaDesafio, string>> = {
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
const classificarDesafio = (texto: string): TemaDesafio | null => {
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
const sugerirTrilha = (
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
    throw new ORPCError("CONFLITO", {
      ...errosBase.CONFLITO,
      message: "A empresa não tem nenhum curso no pacote",
    });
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

/** O perfil pertence ao aluno; a instância do mock delimita seu estado. */
export const criarMockPerfilInicial = (
  catalogo: Catalogo,
  perfisIniciais: Iterable<readonly [UsuarioId, PerfilAluno | null]>,
) => {
  const perfis = new Map(perfisIniciais);

  const ler = (usuarioId: UsuarioId): PerfilInicial => {
    const perfil = perfis.get(usuarioId);
    return perfil === undefined || perfil === null
      ? { estado: "pendente" }
      : { estado: "respondido", perfil };
  };

  const objetivos = (usuarioId: UsuarioId): readonly ObjetivoAluno[] => {
    const perfil = ler(usuarioId);
    return perfil.estado === "respondido" ? perfil.perfil.objetivos : [];
  };

  const responder = (
    usuarioId: UsuarioId,
    input: ResponderPerfilInicial,
    cursosVisiveis: readonly CursoCatalogo[],
  ): ResultadoPerfilInicial => {
    const perfil: PerfilAluno = {
      cargo: input.cargo,
      lidera: input.lidera,
      objetivos: input.objetivos,
      // Mesmo uma chamada direta passa pelo filtro fixo da fronteira.
      // Só o tema sai da classificação, sem guardar texto ou máscara.
      tema:
        input.desafio === null
          ? null
          : classificarDesafio(aplicarMascaramento(input.desafio).saida.texto),
    };
    const sugestao = sugerirTrilha(perfil, cursosVisiveis, catalogo);
    perfis.set(usuarioId, perfil);
    return { perfil, sugestao };
  };

  return {
    ler,
    objetivos,
    responder,
    excluir: (usuarioId: UsuarioId) => perfis.delete(usuarioId),
  };
};
