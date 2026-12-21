import {
  aplicarMascaramento,
  errosRecomendacao,
  type ObjetivoAluno,
  type Origem,
  type PerfilAluno,
  type PerfilInicial,
  type RegraRecomendacao,
  type ResponderPerfilInicial,
  type ResultadoPerfilInicial,
  type TemaDesafio,
  type UsuarioId,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";

import type { Catalogo, CursoCatalogo } from "./dados/catalogo";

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

const sugerirTrilha = (
  perfil: PerfilAluno,
  visiveis: readonly CursoCatalogo[],
  catalogo: Catalogo,
  regras: readonly RegraRecomendacao[],
) => {
  const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const cursosOrdenados = [...visiveis].sort(
    (a, b) =>
      comparar(a.base.jornadaId, b.base.jornadaId) ||
      comparar(a.base.titulo, b.base.titulo) ||
      comparar(a.base.id, b.base.id),
  );
  for (const regra of [...regras].sort(
    (a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id),
  )) {
    const condicao = regra.condicao;
    if (
      condicao.tipo !== "objetivo" ||
      !perfil.objetivos.includes(condicao.objetivo)
    )
      continue;
    const alvo = regra.alvo;
    const curso = cursosOrdenados.find((item) => {
      if (alvo.tipo === "curso") return item.base.id === alvo.cursoId;
      return catalogo.jornadas.some(
        (jornada) =>
          jornada.id === item.base.jornadaId && jornada.pilar === alvo.pilar,
      );
    });
    if (curso === undefined) continue;
    const jornada = catalogo.jornadas.find(
      (item) => item.id === curso.base.jornadaId,
    );
    if (jornada === undefined)
      throw new Error(`Curso ${curso.base.id} aponta para jornada inexistente`);
    return {
      cursoId: curso.base.id,
      jornadaId: jornada.id,
      motivo: regra.textoVisivel,
      origem: {
        camada: "aluno",
        definidaPor: `regra de recomendação: ${regra.id}`,
        textoVisivel: regra.textoVisivel,
      } satisfies Origem,
    };
  }
  throw new ORPCError("REGRA_RECOMENDACAO_INDISPONIVEL", {
    ...errosRecomendacao.REGRA_RECOMENDACAO_INDISPONIVEL,
    defined: true,
  });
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
    regras: readonly RegraRecomendacao[],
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
    const sugestao = sugerirTrilha(perfil, cursosVisiveis, catalogo, regras);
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
