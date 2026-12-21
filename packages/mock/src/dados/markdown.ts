import type { NoTexto, TextoRico, Trecho } from "@mind/contrato";
import { Data, Effect } from "effect";

/** O Markdown do conteúdo não tem o que o catálogo exige. */
export class MarkdownInvalidoMock extends Data.TaggedError(
  "MarkdownInvalidoMock",
)<{
  readonly motivo: string;
}> {}

const invalido = (motivo: string) =>
  Effect.fail(new MarkdownInvalidoMock({ motivo }));

/**
 * Converte o Markdown do conteúdo da #5 no texto rico do contrato. Só o
 * que as aulas usam: parágrafos, títulos de nível 3, listas, negrito e
 * itálico. Qualquer outra marca chega aqui como texto, sem ser perdida.
 */

const MARCA = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/;

export const trechosDe = (
  linha: string,
): Effect.Effect<readonly [Trecho, ...Trecho[]], MarkdownInvalidoMock> => {
  const trechos: Trecho[] = [];
  for (const parte of linha.split(MARCA)) {
    if (parte === "") continue;
    if (parte.startsWith("**") && parte.endsWith("**") && parte.length > 4) {
      trechos.push({
        texto: parte.slice(2, -2),
        negrito: true,
        italico: false,
      });
    } else if (
      parte.startsWith("*") &&
      parte.endsWith("*") &&
      parte.length > 2
    ) {
      trechos.push({
        texto: parte.slice(1, -1),
        negrito: false,
        italico: true,
      });
    } else {
      trechos.push({ texto: parte, negrito: false, italico: false });
    }
  }
  const [primeiro, ...resto] = trechos;
  if (primeiro === undefined)
    return invalido(`Linha de Markdown sem texto: ${JSON.stringify(linha)}`);
  return Effect.succeed([primeiro, ...resto]);
};

const ITEM_LISTA = /^(?:(-)|(\d+)\.)\s+(.*)$/;

export const textoRicoDe = (markdown: string) =>
  Effect.gen(function* () {
    const nos: NoTexto[] = [];
    let paragrafo: string[] = [];
    let lista: { ordenada: boolean; itens: string[] } | null = null;

    const fecharParagrafo = Effect.gen(function* () {
      if (paragrafo.length > 0) {
        nos.push({
          tipo: "paragrafo",
          trechos: yield* trechosDe(paragrafo.join(" ")),
        });
        paragrafo = [];
      }
    });
    const fecharLista = Effect.gen(function* () {
      if (lista !== null) {
        const itens = yield* Effect.forEach(lista.itens, trechosDe);
        const [primeiro, ...resto] = itens;
        if (primeiro === undefined)
          return yield* invalido("Lista vazia no Markdown");
        nos.push({
          tipo: "lista",
          ordenada: lista.ordenada,
          itens: [primeiro, ...resto],
        });
        lista = null;
      }
    });

    for (const bruta of markdown.split("\n")) {
      const linha = bruta.trim();
      if (linha === "") {
        yield* fecharParagrafo;
        yield* fecharLista;
        continue;
      }
      const titulo = /^#{3,}\s+(.*)$/.exec(linha);
      if (titulo?.[1] !== undefined) {
        yield* fecharParagrafo;
        yield* fecharLista;
        nos.push({
          tipo: "titulo",
          nivel: 3,
          trechos: yield* trechosDe(titulo[1]),
        });
        continue;
      }
      const item = ITEM_LISTA.exec(linha);
      if (item?.[3] !== undefined) {
        yield* fecharParagrafo;
        const ordenada = item[2] !== undefined;
        if (lista !== null && lista.ordenada !== ordenada) yield* fecharLista;
        if (lista === null) lista = { ordenada, itens: [] };
        lista.itens.push(item[3]);
        continue;
      }
      yield* fecharLista;
      paragrafo.push(linha);
    }
    yield* fecharParagrafo;
    yield* fecharLista;

    const [primeiro, ...resto] = nos;
    if (primeiro === undefined)
      return yield* invalido("Seção de Markdown vazia");
    const texto: TextoRico = [primeiro, ...resto];
    return texto;
  });

/** O texto corrido, sem marcas: para roteiro de vídeo e legendas. */
export const textoSimplesDe = (markdown: string): string =>
  markdown
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*\s][^*]*)\*/g, "$1");

export interface DocumentoMarkdown {
  readonly frente: ReadonlyMap<string, string>;
  readonly titulo: string;
  /** Texto antes da primeira seção `##`. */
  readonly abertura: string;
  readonly secoes: ReadonlyMap<string, string>;
}

/** Lê frontmatter simples (`chave: valor`), o título `#` e as seções `##`. */
export const lerDocumento = (origem: string, texto: string) =>
  Effect.gen(function* () {
    const partes = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(
      texto.replace(/\r\n/g, "\n"),
    );
    const cabecalho = partes?.[1];
    const corpo = partes?.[2];
    if (cabecalho === undefined || corpo === undefined)
      return yield* invalido(`${origem}: falta o frontmatter`);
    const frente = new Map<string, string>();
    for (const linha of cabecalho.split("\n")) {
      const par = /^([\w_]+):\s*(.+)$/.exec(linha.trim());
      if (par?.[1] !== undefined && par[2] !== undefined)
        frente.set(par[1], par[2]);
    }
    const titulo = /^# (.+)$/m.exec(corpo)?.[1];
    if (titulo === undefined)
      return yield* invalido(`${origem}: falta o título`);
    const depoisDoTitulo = corpo.slice(corpo.indexOf(titulo) + titulo.length);
    const [abertura, ...blocos] = depoisDoTitulo.split(/^## /m);
    const secoes = new Map<string, string>();
    for (const bloco of blocos) {
      const quebra = bloco.indexOf("\n");
      secoes.set(bloco.slice(0, quebra).trim(), bloco.slice(quebra + 1).trim());
    }
    const documento: DocumentoMarkdown = {
      frente,
      titulo: titulo.trim(),
      abertura: (yield* exigir(origem, "o texto de abertura", abertura)).trim(),
      secoes,
    };
    return documento;
  });

export const exigir = <T>(
  origem: string,
  nome: string,
  valor: T | undefined,
): Effect.Effect<T, MarkdownInvalidoMock> =>
  valor === undefined
    ? invalido(`${origem}: falta ${nome}`)
    : Effect.succeed(valor);
