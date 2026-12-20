import type { NoTexto, TextoRico, Trecho } from "@mind/contrato";

/**
 * Converte o Markdown do conteúdo da #5 no texto rico do contrato. Só o
 * que as aulas usam: parágrafos, títulos de nível 3, listas, negrito e
 * itálico. Qualquer outra marca chega aqui como texto, sem ser perdida.
 */

const MARCA = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/;

export const trechosDe = (linha: string): readonly [Trecho, ...Trecho[]] => {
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
  if (primeiro === undefined) {
    throw new Error(`Linha de Markdown sem texto: ${JSON.stringify(linha)}`);
  }
  return [primeiro, ...resto];
};

const ITEM_LISTA = /^(?:(-)|(\d+)\.)\s+(.*)$/;

export const textoRicoDe = (markdown: string): TextoRico => {
  const nos: NoTexto[] = [];
  let paragrafo: string[] = [];
  let lista: { ordenada: boolean; itens: string[] } | null = null;

  const fecharParagrafo = () => {
    if (paragrafo.length > 0) {
      nos.push({ tipo: "paragrafo", trechos: trechosDe(paragrafo.join(" ")) });
      paragrafo = [];
    }
  };
  const fecharLista = () => {
    if (lista !== null) {
      const itens = lista.itens.map(trechosDe);
      const [primeiro, ...resto] = itens;
      if (primeiro === undefined) throw new Error("Lista vazia no Markdown");
      nos.push({
        tipo: "lista",
        ordenada: lista.ordenada,
        itens: [primeiro, ...resto],
      });
      lista = null;
    }
  };

  for (const bruta of markdown.split("\n")) {
    const linha = bruta.trim();
    if (linha === "") {
      fecharParagrafo();
      fecharLista();
      continue;
    }
    const titulo = /^#{3,}\s+(.*)$/.exec(linha);
    if (titulo?.[1] !== undefined) {
      fecharParagrafo();
      fecharLista();
      nos.push({ tipo: "titulo", nivel: 3, trechos: trechosDe(titulo[1]) });
      continue;
    }
    const item = ITEM_LISTA.exec(linha);
    if (item?.[3] !== undefined) {
      fecharParagrafo();
      const ordenada = item[2] !== undefined;
      if (lista !== null && lista.ordenada !== ordenada) fecharLista();
      if (lista === null) lista = { ordenada, itens: [] };
      lista.itens.push(item[3]);
      continue;
    }
    fecharLista();
    paragrafo.push(linha);
  }
  fecharParagrafo();
  fecharLista();

  const [primeiro, ...resto] = nos;
  if (primeiro === undefined) throw new Error("Seção de Markdown vazia");
  return [primeiro, ...resto];
};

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
export const lerDocumento = (
  origem: string,
  texto: string,
): DocumentoMarkdown => {
  const partes = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(
    texto.replace(/\r\n/g, "\n"),
  );
  const cabecalho = partes?.[1];
  const corpo = partes?.[2];
  if (cabecalho === undefined || corpo === undefined) {
    throw new Error(`${origem}: falta o frontmatter`);
  }
  const frente = new Map<string, string>();
  for (const linha of cabecalho.split("\n")) {
    const par = /^([\w_]+):\s*(.+)$/.exec(linha.trim());
    if (par?.[1] !== undefined && par[2] !== undefined)
      frente.set(par[1], par[2]);
  }
  const titulo = /^# (.+)$/m.exec(corpo)?.[1];
  if (titulo === undefined) throw new Error(`${origem}: falta o título`);
  const depoisDoTitulo = corpo.slice(corpo.indexOf(titulo) + titulo.length);
  const [abertura, ...blocos] = depoisDoTitulo.split(/^## /m);
  const secoes = new Map<string, string>();
  for (const bloco of blocos) {
    const quebra = bloco.indexOf("\n");
    secoes.set(bloco.slice(0, quebra).trim(), bloco.slice(quebra + 1).trim());
  }
  return {
    frente,
    titulo: titulo.trim(),
    abertura: exigir(origem, "o texto de abertura", abertura).trim(),
    secoes,
  };
};

export const exigir = <T>(
  origem: string,
  nome: string,
  valor: T | undefined,
): T => {
  if (valor === undefined) throw new Error(`${origem}: falta ${nome}`);
  return valor;
};
