import { aplicarMascaramento } from "@mind/contrato";

/** Um parágrafo fechado: o texto sem as marcas e as chaves que ele citou. */
export interface ParagrafoRedigido {
  readonly texto: string;
  readonly chaves: readonly string[];
}

// Aceita [c0][c3] e também [c0, c3].
const marca = /\s*\[(c\d+(?:\s*,\s*c\d+)*)\]/g;
const temMarca = /\[c\d+(?:\s*,\s*c\d+)*\]/;
// Um telefone tem espaços por dentro: o fim feito só de dígitos e sinais
// de telefone espera o próximo texto antes de aparecer.
const fimDeTelefone = /[\d()+.\s-]*$/;
const fimDeParagrafo = /\n\s*\n/g;

const semMarcas = (texto: string) => texto.replace(marca, "").trim();

const fechar = (bruto: string): ParagrafoRedigido | null => {
  const texto = semMarcas(bruto);
  if (texto.length === 0) return null;
  return {
    texto,
    chaves: [
      ...new Set(
        Array.from(bruto.matchAll(marca)).flatMap(([, chaves]) =>
          chaves === undefined ? [] : chaves.split(/\s*,\s*/),
        ),
      ),
    ],
  };
};

/**
 * Lê a resposta do modelo token a token. Um parágrafo fecha na linha em
 * branco que vem depois de pelo menos uma chave citada; uma linha em branco
 * antes de qualquer citação continua o mesmo parágrafo. O rascunho mostra o
 * texto até o último espaço, já sem marcas e com a máscara do contrato,
 * para nem um dado pela metade nem uma marca pela metade aparecerem.
 * Vale para uma resposta só: cada pergunta cria a sua.
 */
export const criarRedacao = () => {
  let pendente = "";
  let enviado = "";

  const rascunho = () => {
    const ultimoEspaco = pendente.search(/\s\S*$/);
    const visivel = (
      ultimoEspaco < 0 ? "" : pendente.slice(0, ultimoEspaco)
    ).replace(fimDeTelefone, "");
    const texto = aplicarMascaramento(semMarcas(visivel)).saida.texto;
    if (texto === enviado) return null;
    let desde = 0;
    const limite = Math.min(texto.length, enviado.length);
    while (desde < limite && texto[desde] === enviado[desde]) desde++;
    enviado = texto;
    return { desde, texto: texto.slice(desde) };
  };

  return {
    receber: (token: string) => {
      pendente += token;
      const paragrafos: ParagrafoRedigido[] = [];
      let inicio = 0;
      for (const quebra of pendente.matchAll(fimDeParagrafo)) {
        const bruto = pendente.slice(inicio, quebra.index);
        // Só fecha com texto e citação; marcas soltas seguem para o próximo.
        if (!temMarca.test(bruto) || semMarcas(bruto).length === 0) continue;
        const paragrafo = fechar(bruto);
        if (paragrafo !== null) paragrafos.push(paragrafo);
        inicio = quebra.index + quebra[0].length;
      }
      if (inicio > 0) {
        pendente = pendente.slice(inicio);
        enviado = "";
      }
      return { paragrafos, rascunho: rascunho() };
    },
    /** O que sobrou no fim do fluxo: um parágrafo, nada, ou texto sem citação. */
    encerrar: () => {
      const bruto = pendente;
      pendente = "";
      enviado = "";
      if (semMarcas(bruto).length === 0) return { tipo: "vazio" as const };
      const paragrafo = fechar(bruto);
      return paragrafo === null || paragrafo.chaves.length === 0
        ? { tipo: "sem_citacao" as const }
        : { tipo: "paragrafo" as const, paragrafo };
    },
  };
};
