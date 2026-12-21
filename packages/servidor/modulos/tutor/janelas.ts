import type { CandidatoTutor } from "./modelos";

/** Janela de contexto do Clef-flash, em tokens, perguntas incluídas. */
export const janelaClefTokens = 24_576;
/** O Clef aceita de 1 a 64 perguntas por chamada. */
export const perguntasPorJanela = 64;
/** Quantas chamadas ao Clef correm juntas para ler o catálogo inteiro. */
export const janelasEmParalelo = 4;
/** Acima disso o catálogo não cabe em janelas, pelo limite de perguntas. */
export const trechosNaLeituraCompleta = perguntasPorJanela * janelasEmParalelo;

/**
 * O Clef corta o fim do `state` sem avisar quando ele passa da janela, então
 * a conta é conservadora: três caracteres por token, a pergunta de cada
 * trecho com o seu custo e uma folga para a estrutura da chamada.
 */
const tokensEstimados = (texto: string) => Math.ceil(texto.length / 3);
const tokensPorPergunta = 80;
const folga = 1_024;

/**
 * Divide o catálogo em janelas que cabem no Clef, na ordem recebida. Devolve
 * `null` quando o catálogo pede mais janelas do que as que correm juntas:
 * aí a pergunta segue pela busca vetorial com reranqueamento.
 */
export const dividirEmJanelas = (
  fixo: string,
  candidatos: readonly CandidatoTutor[],
): readonly (readonly CandidatoTutor[])[] | null => {
  const orcamento = janelaClefTokens - folga - tokensEstimados(fixo);
  const janelas: CandidatoTutor[][] = [];
  let atual: CandidatoTutor[] = [];
  let usados = 0;
  for (const candidato of candidatos) {
    const custo =
      tokensEstimados(JSON.stringify(candidato)) + tokensPorPergunta;
    if (custo > orcamento) return null;
    if (atual.length === perguntasPorJanela || usados + custo > orcamento) {
      janelas.push(atual);
      atual = [];
      usados = 0;
    }
    atual.push(candidato);
    usados += custo;
  }
  if (atual.length > 0) janelas.push(atual);
  return janelas.length <= janelasEmParalelo ? janelas : null;
};
