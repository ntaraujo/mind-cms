import {
  aulaIdSchema,
  arquivoMidiaIdSchema,
  blocoIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
  type AulaId,
  type AulaPersistida,
  type AulaResumo,
  type ArquivoMidiaId,
  type BlocoAulaPersistido,
  type CursoDetalhe,
  type CursoId,
  type Jornada,
  type ModuloId,
  type Pilar,
  type PublicacaoAtualAulaParaIndice,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import {
  exigir,
  lerDocumento,
  textoRicoDe,
  textoSimplesDe,
  trechosDe,
} from "./markdown";
import { roteiroDe } from "./roteiro";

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
  readonly publicada: AulaPersistida;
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

const listarAulasDoCurso = (
  arquivos: ArquivosConteudo,
  arquivoCurso: string,
) => {
  const prefixo = arquivoCurso.replace(/\.md$/, "");
  return listar(arquivos, "aulas/").filter((nome) =>
    new RegExp(`^${prefixo}-\\d+\\.md$`).test(nome),
  );
};

const pilarDoCurso = (
  arquivo: string,
  documento: ReturnType<typeof lerDocumento>,
) =>
  pilarDe(
    arquivo,
    exigir(arquivo, "a jornada", documento.frente.get("jornada")),
  );

const identificarAula = (arquivo: string, pilar: Pilar, tipoBruto: string) => {
  const slug = arquivo.replace(/\.md$/, "").replace(`${pilar}-`, "");
  const tipo =
    tipoBruto === "vídeo" ? "video" : tipoBruto === "texto" ? "texto" : null;
  if (tipo === null)
    throw new Error(`${arquivo}: tipo de aula desconhecido "${tipoBruto}"`);
  return { slug, tipo } satisfies { slug: string; tipo: AulaResumo["tipo"] };
};

const referenciasVideo = (slug: string) => ({
  arquivoId: arquivoMidiaIdSchema.parse(`midia-video-${slug}`),
  legendaId: arquivoMidiaIdSchema.parse(`midia-legenda-${slug}`),
});

export const listarVideosDoAcervo = (arquivos: ArquivosConteudo) =>
  listar(arquivos, "cursos/").flatMap((arquivoCurso) => {
    const curso = lerDocumento(
      arquivoCurso,
      lerTexto(arquivos, `cursos/${arquivoCurso}`),
    );
    const pilar = pilarDoCurso(arquivoCurso, curso);
    return listarAulasDoCurso(arquivos, arquivoCurso).flatMap((arquivo) => {
      const aula = lerDocumento(
        arquivo,
        lerTexto(arquivos, `aulas/${arquivo}`),
      );
      const { slug, tipo } = identificarAula(
        arquivo,
        pilar,
        exigir(arquivo, "o tipo", aula.frente.get("tipo")),
      );
      return tipo === "video" ? [referenciasVideo(slug)] : [];
    });
  });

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

export const caminhoVideo = (aulaSlug: string) => `/midia/${aulaSlug}.mp4`;
export const caminhoLegendas = (aulaSlug: string) => `/midia/${aulaSlug}.vtt`;

export type LeituraAcervoMock = (
  caminho: string,
  signal: AbortSignal,
) => Promise<Response>;

/** A leitura de um arquivo do acervo falhou, foi abortada ou estourou o prazo. */
export class FalhaLeituraAcervoMock extends Data.TaggedError(
  "FalhaLeituraAcervoMock",
)<{
  readonly caminho: string;
  readonly cause: unknown;
}> {}

/** O acervo respondeu sem o arquivo da legenda. */
export class LegendaAcervoIndisponivelMock extends Data.TaggedError(
  "LegendaAcervoIndisponivelMock",
)<{
  readonly caminho: string;
  readonly status: number;
}> {}

export const lerAcervoComPrazo = (
  lerAcervo: LeituraAcervoMock,
  caminho: string,
  signal: AbortSignal | undefined,
) =>
  Effect.suspend(() => {
    const prazo = AbortSignal.timeout(10_000);
    const tentativa =
      signal === undefined ? prazo : AbortSignal.any([prazo, signal]);
    const falha = (cause: unknown) =>
      new FalhaLeituraAcervoMock({ caminho, cause });
    const abortada = Effect.suspend(() =>
      tentativa.aborted ? Effect.fail(falha(tentativa.reason)) : Effect.void,
    );
    // O prazo ou o sinal de quem pediu encerram a leitura na hora, mesmo que
    // a fonte do acervo não respeite o sinal.
    const interrupcao = Effect.callback<never, FalhaLeituraAcervoMock>(
      (retomar) => {
        const aoAbortar = () => retomar(Effect.fail(falha(tentativa.reason)));
        tentativa.addEventListener("abort", aoAbortar, { once: true });
        return Effect.sync(() =>
          tentativa.removeEventListener("abort", aoAbortar),
        );
      },
    );
    const leitura = Effect.gen(function* () {
      const resposta = yield* Effect.tryPromise({
        try: () => lerAcervo(caminho, tentativa),
        catch: falha,
      });
      const corpo = resposta.body;
      if (tentativa.aborted) {
        if (corpo !== null)
          yield* Effect.tryPromise({
            try: () => corpo.cancel(tentativa.reason),
            catch: falha,
          });
        return yield* Effect.fail(falha(tentativa.reason));
      }
      if (!resposta.ok) return { status: resposta.status, conteudo: null };
      const partes: Uint8Array<ArrayBuffer>[] = [];
      if (corpo !== null) {
        yield* Effect.tryPromise({
          try: () =>
            corpo.pipeTo(
              new WritableStream({
                write(parte: Uint8Array<ArrayBuffer>) {
                  partes.push(parte);
                },
              }),
              { signal: tentativa },
            ),
          catch: falha,
        });
      }
      yield* abortada;
      const tipo = resposta.headers.get("content-type");
      const conteudo =
        tipo === null ? new Blob(partes) : new Blob(partes, { type: tipo });
      return { status: resposta.status, conteudo };
    });
    return abortada.pipe(
      Effect.andThen(leitura),
      Effect.raceFirst(interrupcao),
    );
  });

export const carregarLegendasIniciais = (
  lerAcervo: LeituraAcervoMock,
  catalogo: Catalogo,
) =>
  Effect.gen(function* () {
    const legendas = new Map<ArquivoMidiaId, string | Error>();
    const referencias = new Map<ArquivoMidiaId, Blob | Error>();
    yield* Effect.forEach(
      catalogo.aulas.values(),
      (aula) => {
        const videos = aula.publicada.blocos.filter(
          (bloco) => bloco.tipo === "video",
        );
        if (videos.length === 0) return Effect.void;
        const caminho = caminhoLegendas(aula.slug);
        return Effect.gen(function* () {
          const resposta = yield* lerAcervoComPrazo(
            lerAcervo,
            caminho,
            undefined,
          );
          if (resposta.conteudo === null)
            return yield* Effect.fail(
              new LegendaAcervoIndisponivelMock({
                caminho,
                status: resposta.status,
              }),
            );
          const objeto = resposta.conteudo;
          const webvtt = yield* Effect.tryPromise({
            try: () => objeto.text(),
            catch: (cause) => new FalhaLeituraAcervoMock({ caminho, cause }),
          });
          return { objeto, webvtt };
        }).pipe(
          // A falha de uma legenda fica registrada na própria legenda; as
          // outras seguem.
          Effect.match({
            onSuccess: ({ objeto, webvtt }) => {
              for (const bloco of videos) {
                legendas.set(bloco.legendaId, webvtt);
                referencias.set(bloco.legendaId, objeto);
              }
            },
            onFailure: (cause) => {
              const erro = new Error(`Falha ao ler legenda de ${aula.slug}`, {
                cause,
              });
              for (const bloco of videos) {
                legendas.set(bloco.legendaId, erro);
                referencias.set(bloco.legendaId, erro);
              }
            },
          }),
        );
      },
      { concurrency: "unbounded", discard: true },
    );
    return { legendas, referencias };
  });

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
  const pilar = pilarDoCurso(arquivoCurso, documento);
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
    const { slug: aulaSlug, tipo } = identificarAula(
      arquivo,
      pilar,
      exigir(arquivo, "o tipo", doc.frente.get("tipo")),
    );
    const aulaId = aulaIdSchema.parse(`aula-${aulaSlug}`);
    const moduloPosicao = Number(
      exigir(arquivo, "o módulo", doc.frente.get("modulo")),
    );
    const moduloTitulo = exigir(
      arquivo,
      `o título do módulo ${moduloPosicao}`,
      titulosModulos[moduloPosicao - 1],
    );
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
    const blocos: BlocoAulaPersistido[] = [];
    if (tipo === "video") {
      blocos.push({
        id: bloco(blocos.length + 1),
        tipo: "video",
        ...referenciasVideo(aulaSlug),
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

export const carregarCatalogo = (
  arquivos: ArquivosConteudo,
  publicacoesAoVivo: readonly PublicacaoAtualAulaParaIndice[],
): Catalogo => {
  const jornadas = lerJornadas(arquivos);
  const posicaoDaJornada = (curso: CursoCatalogo) =>
    jornadas.findIndex((jornada) => jornada.id === curso.base.jornadaId);
  const cursos = listar(arquivos, "cursos/")
    .map((arquivo) => {
      const desteCurso = listarAulasDoCurso(arquivos, arquivo);
      return montarCurso(arquivos, jornadas, arquivo, desteCurso);
    })
    .sort(
      (a, b) =>
        posicaoDaJornada(a) - posicaoDaJornada(b) ||
        a.ordemNaJornada - b.ordemNaJornada,
    );
  const cursosComAulasAoVivo = cursos.map((curso) => {
    const novas = publicacoesAoVivo.flatMap((publicacao) => {
      if (publicacao.cursoId !== curso.base.id) return [];
      const modulo = exigir(
        curso.slug,
        "o último módulo",
        [...curso.base.modulos].sort((a, b) => b.posicao - a.posicao)[0],
      );
      const { aula } = publicacao;
      const { id, titulo, tipo, duracaoMinutos } = aula;
      return [
        {
          slug: id,
          publicada: aula,
          resumo: { id, titulo, tipo, duracaoMinutos },
          cursoId: curso.base.id,
          cursoSlug: curso.slug,
          moduloId: modulo.id,
          moduloTitulo: modulo.titulo,
          moduloPosicao: modulo.posicao,
          posicaoNoCurso: curso.aulas.length,
          roteiro: [],
        } satisfies AulaCatalogo,
      ];
    });
    const aulas = [...curso.aulas, ...novas].map((aula, posicaoNoCurso) => ({
      ...aula,
      posicaoNoCurso,
    }));
    return {
      ...curso,
      aulas,
      base: {
        ...curso.base,
        modulos: curso.base.modulos.map((modulo) => ({
          ...modulo,
          aulas: [
            ...modulo.aulas,
            ...novas
              .filter((aula) => aula.moduloId === modulo.id)
              .map((aula) => aula.resumo),
          ],
        })),
        totalAulas: aulas.length,
        duracaoMinutos: aulas.reduce(
          (total, aula) => total + aula.resumo.duracaoMinutos,
          0,
        ),
        tipos: [...new Set(aulas.map((aula) => aula.resumo.tipo))],
      },
    };
  });
  return {
    jornadas,
    cursos: new Map(
      cursosComAulasAoVivo.map((curso) => [curso.base.id, curso]),
    ),
    cursosPorSlug: new Map(
      cursosComAulasAoVivo.map((curso) => [curso.slug, curso]),
    ),
    aulas: new Map(
      cursosComAulasAoVivo.flatMap((curso) =>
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
