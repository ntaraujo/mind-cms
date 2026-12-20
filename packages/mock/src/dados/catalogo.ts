import {
  aulaIdSchema,
  blocoIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
  type AulaId,
  type AulaPublicada,
  type AulaResumo,
  type BlocoAula,
  type CursoDetalhe,
  type CursoId,
  type Jornada,
  type ModuloId,
  type Pilar,
} from "@mind/contrato";

import {
  exigir,
  lerDocumento,
  textoRicoDe,
  textoSimplesDe,
  trechosDe,
} from "./markdown";

/**
 * O catálogo do mock é o conteúdo da #5, os arquivos de
 * `packages/seed/conteudo`. Quem sobe o mock entrega esses arquivos (no
 * navegador, o bundler; num processo, o sistema de arquivos), com o caminho
 * relativo à pasta `conteudo` como chave. Não há uma segunda cópia das aulas.
 */
export type ArquivosConteudo = ReadonlyMap<string, string>;

/** Cada fala do roteiro vira um slide desta duração no vídeo gerado. */
export const SEGUNDOS_POR_FALA = 7;

/** Curso sem o encontro ligado, que depende da empresa de quem lê. */
export type CursoBase = Omit<CursoDetalhe, "encontro">;

export interface AulaCatalogo {
  /** O nome do arquivo da aula sem a jornada: dá o id e o nome da mídia. */
  readonly slug: string;
  readonly publicada: Exclude<AulaPublicada, { tipo: "ao_vivo" }>;
  readonly resumo: AulaResumo;
  readonly cursoId: CursoId;
  readonly cursoSlug: string;
  readonly moduloId: ModuloId;
  readonly moduloTitulo: string;
  readonly moduloPosicao: number;
  /** Posição da aula no curso inteiro, começando em zero. */
  readonly posicaoNoCurso: number;
  /** Falas do vídeo, quando a aula é de vídeo; o gerador de mídia usa as mesmas. */
  readonly roteiro: readonly string[];
}

export interface CursoCatalogo {
  readonly slug: string;
  /** Posição sugerida do curso dentro da jornada. */
  readonly ordemNaJornada: number;
  readonly base: CursoBase;
  readonly aulas: readonly AulaCatalogo[];
}

export interface Catalogo {
  readonly jornadas: readonly Jornada[];
  readonly cursos: ReadonlyMap<CursoId, CursoCatalogo>;
  readonly cursosPorSlug: ReadonlyMap<string, CursoCatalogo>;
  readonly aulas: ReadonlyMap<AulaId, AulaCatalogo>;
}

const PILARES: Readonly<Record<string, Pilar>> = {
  Flow: "flow",
  Focus: "focus",
  Mastery: "mastery",
};

const pilarDe = (origem: string, nome: string): Pilar =>
  exigir(origem, `uma jornada conhecida (veio "${nome}")`, PILARES[nome]);

const lerTexto = (arquivos: ArquivosConteudo, caminho: string) =>
  exigir("conteúdo", `o arquivo ${caminho}`, arquivos.get(caminho));

const listar = (arquivos: ArquivosConteudo, pasta: string) =>
  [...arquivos.keys()]
    .filter((caminho) => caminho.startsWith(pasta) && caminho.endsWith(".md"))
    .map((caminho) => caminho.slice(pasta.length))
    .sort();

const lerJornadas = (arquivos: ArquivosConteudo): readonly Jornada[] => {
  const texto = lerTexto(arquivos, "jornadas.md").replace(/\r\n/g, "\n");
  return texto
    .split(/^## /m)
    .slice(1)
    .map((bloco) => {
      const quebra = bloco.indexOf("\n");
      const cabecalho = bloco.slice(0, quebra).trim();
      const [nome, tema] = cabecalho.split(" · ");
      const origem = `jornadas.md (${cabecalho})`;
      const pilar = pilarDe(origem, exigir(origem, "o nome", nome));
      return {
        id: jornadaIdSchema.parse(`jornada-${pilar}`),
        pilar,
        nome: exigir(origem, "o nome", nome),
        tema: exigir(origem, "o tema", tema),
        descricao: bloco.slice(quebra + 1).trim(),
      };
    });
};

const itensDeLista = (origem: string, texto: string): string[] =>
  texto
    .split("\n")
    .map((linha) => /^(?:-|\d+\.)\s+(.+)$/.exec(linha.trim())?.[1])
    .filter((item): item is string => item !== undefined)
    .map((item) => {
      if (item.trim() === "") throw new Error(`${origem}: item vazio`);
      return item.trim();
    });

const minutosDe = (origem: string, valor: string): number => {
  const minutos = /^(\d+)\s*min/.exec(valor)?.[1];
  return Number(exigir(origem, "a duração em minutos", minutos));
};

/** As falas do vídeo: as frases do texto de "Aprender", sem as listas. */
const roteiroDe = (aprender: string): string[] =>
  textoSimplesDe(aprender)
    .split("\n")
    .filter(
      (linha) => linha.trim() !== "" && !/^(?:-|\d+\.|#)/.test(linha.trim()),
    )
    .join(" ")
    .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/)
    .map((frase) => frase.trim())
    .filter((frase) => frase !== "");

export const caminhoVideo = (aulaSlug: string) => `/midia/${aulaSlug}.mp4`;
export const caminhoLegendas = (aulaSlug: string) => `/midia/${aulaSlug}.vtt`;

const montarCurso = (
  arquivos: ArquivosConteudo,
  jornadas: readonly Jornada[],
  arquivoCurso: string,
  arquivosAula: readonly string[],
): CursoCatalogo => {
  const documento = lerDocumento(
    arquivoCurso,
    lerTexto(arquivos, `cursos/${arquivoCurso}`),
  );
  const pilar = pilarDe(
    arquivoCurso,
    exigir(arquivoCurso, "a jornada", documento.frente.get("jornada")),
  );
  const jornada = exigir(
    arquivoCurso,
    "a jornada no jornadas.md",
    jornadas.find((item) => item.pilar === pilar),
  );
  const slug = arquivoCurso.replace(/\.md$/, "").replace(`${pilar}-`, "");
  const cursoId = cursoIdSchema.parse(`curso-${slug}`);
  const titulosModulos = itensDeLista(
    arquivoCurso,
    exigir(arquivoCurso, "a seção Módulos", documento.secoes.get("Módulos")),
  );

  const aulas: AulaCatalogo[] = arquivosAula.map((arquivo, posicaoNoCurso) => {
    const doc = lerDocumento(arquivo, lerTexto(arquivos, `aulas/${arquivo}`));
    const aulaSlug = arquivo.replace(/\.md$/, "").replace(`${pilar}-`, "");
    const aulaId = aulaIdSchema.parse(`aula-${aulaSlug}`);
    const moduloPosicao = Number(
      exigir(arquivo, "o módulo", doc.frente.get("modulo")),
    );
    const moduloTitulo = exigir(
      arquivo,
      `o título do módulo ${moduloPosicao}`,
      titulosModulos[moduloPosicao - 1],
    );
    const tipoBruto = exigir(arquivo, "o tipo", doc.frente.get("tipo"));
    const tipo =
      tipoBruto === "vídeo" ? "video" : tipoBruto === "texto" ? "texto" : null;
    if (tipo === null)
      throw new Error(`${arquivo}: tipo de aula desconhecido "${tipoBruto}"`);
    const aprender = exigir(
      arquivo,
      "a seção Aprender",
      doc.secoes.get("Aprender"),
    );
    const aplique = exigir(
      arquivo,
      "a seção Aplique isso",
      doc.secoes.get("Aplique isso"),
    );
    const reflita = exigir(
      arquivo,
      "a seção Reflita",
      doc.secoes.get("Reflita"),
    );
    const fontes = exigir(arquivo, "a seção Fontes", doc.secoes.get("Fontes"));
    const roteiro = tipo === "video" ? roteiroDe(aprender) : [];

    const bloco = (n: number) => blocoIdSchema.parse(`${aulaId}-bloco-${n}`);
    const blocos: BlocoAula[] = [];
    if (tipo === "video") {
      blocos.push({
        id: bloco(blocos.length + 1),
        tipo: "video",
        url: caminhoVideo(aulaSlug),
        legendasUrl: caminhoLegendas(aulaSlug),
        duracaoSegundos: roteiro.length * SEGUNDOS_POR_FALA,
      });
    }
    blocos.push({
      id: bloco(blocos.length + 1),
      tipo: "texto",
      conteudo: textoRicoDe(aprender),
    });
    blocos.push({
      id: bloco(blocos.length + 1),
      tipo: "aplique",
      conteudo: textoRicoDe(aplique),
    });
    blocos.push({
      id: bloco(blocos.length + 1),
      tipo: "reflita",
      pergunta: textoSimplesDe(reflita).replace(/\s+/g, " ").trim(),
    });
    blocos.push({
      id: bloco(blocos.length + 1),
      tipo: "texto",
      conteudo: [
        { tipo: "titulo", nivel: 3, trechos: trechosDe("Fontes") },
        ...textoRicoDe(fontes),
      ],
    });

    const duracaoMinutos = minutosDe(
      arquivo,
      exigir(arquivo, "a duração", doc.frente.get("duracao_estimada")),
    );
    const base = { id: aulaId, titulo: doc.titulo, duracaoMinutos, blocos };
    return {
      slug: aulaSlug,
      publicada:
        tipo === "video"
          ? { ...base, tipo: "video" }
          : { ...base, tipo: "texto" },
      resumo: { id: aulaId, titulo: doc.titulo, tipo, duracaoMinutos },
      cursoId,
      cursoSlug: slug,
      moduloId: moduloIdSchema.parse(`modulo-${slug}-${moduloPosicao}`),
      moduloTitulo,
      moduloPosicao,
      posicaoNoCurso,
      roteiro,
    };
  });

  const modulos = titulosModulos.map((titulo, indice) => {
    const daqui = aulas.filter((aula) => aula.moduloPosicao === indice + 1);
    const [primeira, ...resto] = daqui.map((aula) => aula.resumo);
    return {
      id: moduloIdSchema.parse(`modulo-${slug}-${indice + 1}`),
      posicao: indice + 1,
      titulo,
      aulas: [
        exigir(arquivoCurso, `aulas no módulo ${indice + 1}`, primeira),
        ...resto,
      ],
    };
  });
  const [primeiroModulo, ...outrosModulos] = modulos;
  const objetivos = itensDeLista(
    arquivoCurso,
    exigir(
      arquivoCurso,
      "a seção Objetivos",
      documento.secoes.get("Objetivos"),
    ),
  );
  const [primeiroObjetivo, ...outrosObjetivos] = objetivos;
  const tipos = [...new Set(aulas.map((aula) => aula.resumo.tipo))];
  const [primeiroTipo, ...outrosTipos] = tipos;

  return {
    slug,
    ordemNaJornada: Number(
      exigir(arquivoCurso, "a ordem", documento.frente.get("ordem")),
    ),
    aulas,
    base: {
      id: cursoId,
      jornadaId: jornada.id,
      titulo: documento.titulo,
      subtitulo: documento.abertura,
      descricao: exigir(
        arquivoCurso,
        "a seção Descrição",
        documento.secoes.get("Descrição"),
      ),
      objetivos: [
        exigir(arquivoCurso, "objetivos", primeiroObjetivo),
        ...outrosObjetivos,
      ],
      modulos: [
        exigir(arquivoCurso, "módulos", primeiroModulo),
        ...outrosModulos,
      ],
      duracaoMinutos: aulas.reduce(
        (total, aula) => total + aula.resumo.duracaoMinutos,
        0,
      ),
      totalAulas: aulas.length,
      tipos: [exigir(arquivoCurso, "aulas", primeiroTipo), ...outrosTipos],
    },
  };
};

export const carregarCatalogo = (arquivos: ArquivosConteudo): Catalogo => {
  const jornadas = lerJornadas(arquivos);
  const arquivosAula = listar(arquivos, "aulas/");
  const posicaoDaJornada = (curso: CursoCatalogo) =>
    jornadas.findIndex((jornada) => jornada.id === curso.base.jornadaId);
  const cursos = listar(arquivos, "cursos/")
    .map((arquivo) => {
      const prefixo = arquivo.replace(/\.md$/, "");
      const desteCurso = arquivosAula.filter((nome) =>
        new RegExp(`^${prefixo}-\\d+\\.md$`).test(nome),
      );
      return montarCurso(arquivos, jornadas, arquivo, desteCurso);
    })
    .sort(
      (a, b) =>
        posicaoDaJornada(a) - posicaoDaJornada(b) ||
        a.ordemNaJornada - b.ordemNaJornada,
    );
  return {
    jornadas,
    cursos: new Map(cursos.map((curso) => [curso.base.id, curso])),
    cursosPorSlug: new Map(cursos.map((curso) => [curso.slug, curso])),
    aulas: new Map(
      cursos.flatMap((curso) =>
        curso.aulas.map((aula): [AulaId, AulaCatalogo] => [
          aula.resumo.id,
          aula,
        ]),
      ),
    ),
  };
};

/** A primeira frase do "aplique isso", sem marcas, para o lembrete. */
export const acaoDoAplique = (aula: AulaCatalogo): string | null => {
  const aplique = aula.publicada.blocos.find(
    (bloco) => bloco.tipo === "aplique",
  );
  if (aplique === undefined || aplique.tipo !== "aplique") return null;
  const primeiro = aplique.conteudo.find((no) => no.tipo === "paragrafo");
  if (primeiro === undefined || primeiro.tipo !== "paragrafo") return null;
  const texto = primeiro.trechos.map((trecho) => trecho.texto).join("");
  const frase = /^.+?[.!?](?=\s|$)/.exec(texto)?.[0];
  return frase === undefined ? texto : frase;
};
