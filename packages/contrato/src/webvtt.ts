import { Data, Effect } from "effect";

import { entidadesHtml } from "./entidades-html";

/** O texto não é um WebVTT válido; `motivo` diz qual regra ele quebrou. */
export class WebVttInvalido extends Data.TaggedError("WebVttInvalido")<{
  readonly motivo: string;
}> {}

const invalido = (motivo: string) =>
  Effect.fail(new WebVttInvalido({ motivo }));

const tamanhoMaximoEntidade = Math.max(
  ...Array.from(entidadesHtml.keys(), (nome) => nome.length),
);

const substituicoesNumericas = new Map([
  [0x80, 0x20ac],
  [0x82, 0x201a],
  [0x83, 0x0192],
  [0x84, 0x201e],
  [0x85, 0x2026],
  [0x86, 0x2020],
  [0x87, 0x2021],
  [0x88, 0x02c6],
  [0x89, 0x2030],
  [0x8a, 0x0160],
  [0x8b, 0x2039],
  [0x8c, 0x0152],
  [0x8e, 0x017d],
  [0x91, 0x2018],
  [0x92, 0x2019],
  [0x93, 0x201c],
  [0x94, 0x201d],
  [0x95, 0x2022],
  [0x96, 0x2013],
  [0x97, 0x2014],
  [0x98, 0x02dc],
  [0x99, 0x2122],
  [0x9a, 0x0161],
  [0x9b, 0x203a],
  [0x9c, 0x0153],
  [0x9e, 0x017e],
  [0x9f, 0x0178],
]);

const referencia = (texto: string, inicio: number) => {
  const resto = texto.slice(inicio);
  const numerica = /^&#(?:[xX][0-9a-fA-F]+|[0-9]+);?/.exec(resto);
  if (numerica !== null) {
    const digitos = numerica[0].slice(2).replace(/;$/, "");
    const hexadecimal = /^[xX]/.test(digitos);
    let codigo = hexadecimal
      ? Number.parseInt(digitos.slice(1), 16)
      : Number.parseInt(digitos, 10);
    if (
      codigo === 0 ||
      codigo > 0x10ffff ||
      (codigo >= 0xd800 && codigo <= 0xdfff)
    ) {
      codigo = 0xfffd;
    } else {
      const substituicao = substituicoesNumericas.get(codigo);
      if (substituicao !== undefined) codigo = substituicao;
    }
    return { texto: String.fromCodePoint(codigo), tamanho: numerica[0].length };
  }

  const candidato = /^&[a-zA-Z0-9]+;?/.exec(
    resto.slice(0, tamanhoMaximoEntidade),
  );
  if (candidato !== null) {
    for (let tamanho = candidato[0].length; tamanho > 1; tamanho--) {
      const entidade = entidadesHtml.get(candidato[0].slice(0, tamanho));
      if (entidade !== undefined) return { texto: entidade, tamanho };
    }
  }
  return { texto: "&", tamanho: 1 };
};

const textoCue = (entrada: string) => {
  let resultado = "";
  let indice = 0;
  while (indice < entrada.length) {
    const caractere = entrada[indice];
    if (caractere === "&") {
      const entidade = referencia(entrada, indice);
      resultado += entidade.texto;
      indice += entidade.tamanho;
    } else if (caractere === "<") {
      const fim = entrada.indexOf(">", indice + 1);
      indice = fim === -1 ? entrada.length : fim + 1;
    } else {
      resultado += caractere;
      indice++;
    }
  }
  return resultado;
};

/**
 * O instante do timestamp em milissegundos. A expressão fixa as posições
 * do fim (`mm:ss.mmm`), e o que vem antes de `mm:` são as horas.
 */
const timestamp = (valor: string) =>
  /^(?:\d{2,}:)?[0-5]\d:[0-5]\d\.\d{3}$/.test(valor)
    ? Effect.succeed(
        (valor.length > 9 ? BigInt(valor.slice(0, -10)) : 0n) * 3600000n +
          BigInt(valor.slice(-9, -7)) * 60000n +
          BigInt(valor.slice(-6, -4)) * 1000n +
          BigInt(valor.slice(-3)),
      )
    : invalido("Timestamp WebVTT inválido");

const percentual = (valor: string) => {
  const partes = /^(\d+)(?:\.(\d+))?%$/.exec(valor);
  if (partes === null || partes[1] === undefined) return false;
  const inteiro = BigInt(partes[1]);
  return (
    inteiro < 100n ||
    (inteiro === 100n && (partes[2] === undefined || /^0+$/.test(partes[2])))
  );
};

const validarConfiguracoes = (configuracoes: string) =>
  Effect.gen(function* () {
    const nomes = new Set<string>();
    for (const configuracao of configuracoes.split(/[ \t]+/)) {
      if (configuracao === "") continue;
      const separador = configuracao.indexOf(":");
      if (
        separador <= 0 ||
        separador === configuracao.length - 1 ||
        configuracao.includes("-->")
      ) {
        return yield* invalido("Configuração WebVTT inválida");
      }
      const nome = configuracao.slice(0, separador);
      const valor = configuracao.slice(separador + 1);
      if (
        nome !== "vertical" &&
        nome !== "line" &&
        nome !== "position" &&
        nome !== "size" &&
        nome !== "align" &&
        nome !== "region"
      ) {
        continue;
      }
      if (nomes.has(nome)) {
        return yield* invalido("Configuração WebVTT duplicada");
      }
      nomes.add(nome);

      let valido = false;
      if (nome === "vertical") {
        valido = valor === "rl" || valor === "lr";
      } else if (nome === "align") {
        valido = /^(?:start|center|end|left|right)$/.test(valor);
      } else if (nome === "size") {
        valido = percentual(valor);
      } else if (nome === "line") {
        const partes = /^([^,]+)(?:,(start|center|end))?$/.exec(valor);
        const deslocamento = partes === null ? undefined : partes[1];
        valido =
          deslocamento !== undefined &&
          (/^-?\d+$/.test(deslocamento) || percentual(deslocamento));
      } else if (nome === "position") {
        const partes = /^([^,]+)(?:,(line-left|center|line-right))?$/.exec(
          valor,
        );
        const posicao = partes === null ? undefined : partes[1];
        valido = posicao !== undefined && percentual(posicao);
      } else {
        valido = true;
      }
      if (!valido) return yield* invalido("Configuração WebVTT inválida");
    }
  });

/**
 * Os textos das cues de um WebVTT, na ordem. Falha com `WebVttInvalido`
 * quando o arquivo quebra uma regra do formato.
 */
export const textoWebVtt = (webvtt: string) =>
  Effect.gen(function* () {
    const linhas = webvtt
      .replace(/^\uFEFF/, "")
      .replace(/\r\n?/g, "\n")
      .split("\n");
    const cabecalho = linhas[0];
    if (
      cabecalho === undefined ||
      !/^WEBVTT(?:[ \t][^\r\n]*)?$/.test(cabecalho) ||
      linhas[1] !== "" ||
      linhas.length < 3
    ) {
      return yield* invalido("Cabeçalho WebVTT inválido");
    }

    const trechos: string[] = [];
    let inicioAnterior = 0n;
    let encontrouCue = false;
    let indice = 2;
    while (indice < linhas.length) {
      const primeira = linhas[indice];
      if (primeira === undefined) break;
      if (primeira === "") {
        indice++;
        continue;
      }
      const bloco: string[] = [];
      while (indice < linhas.length) {
        const linha = linhas[indice];
        if (linha === undefined || linha === "") break;
        bloco.push(linha);
        indice++;
      }

      if (/^NOTE(?:[ \t]|$)/.test(primeira)) {
        if (
          bloco.some((linha) => linha.includes("-->")) ||
          indice === linhas.length
        ) {
          return yield* invalido("Comentário WebVTT inválido");
        }
        continue;
      }
      if (/^(?:STYLE|REGION)[ \t]*$/.test(primeira)) {
        if (encontrouCue || bloco.some((linha) => linha.includes("-->"))) {
          return yield* invalido("Bloco WebVTT inválido");
        }
        continue;
      }

      const posicaoTempos = primeira.includes("-->") ? 0 : 1;
      const tempos = bloco[posicaoTempos];
      if (tempos === undefined) return yield* invalido("Cue WebVTT sem tempos");
      if (!/^\S+[ \t]+-->[ \t]+\S+(?:[ \t]+.*)?$/.test(tempos)) {
        return yield* invalido("Tempos WebVTT inválidos");
      }
      // A expressão acima fixa a forma: início, seta, fim e, depois de um
      // espaço, as configurações.
      const seta = tempos.indexOf("-->");
      const inicioTexto = tempos.slice(0, seta).trimEnd();
      const depois = tempos.slice(seta + 3).trimStart();
      const espaco = depois.search(/[ \t]/);
      const fimTexto = espaco === -1 ? depois : depois.slice(0, espaco);
      if (espaco !== -1) yield* validarConfiguracoes(depois.slice(espaco));
      const inicio = yield* timestamp(inicioTexto);
      const fim = yield* timestamp(fimTexto);
      if (fim <= inicio || (encontrouCue && inicio < inicioAnterior)) {
        return yield* invalido("Intervalo WebVTT inválido");
      }
      const conteudo = bloco.slice(posicaoTempos + 1).join("\n");
      if (conteudo.includes("-->")) {
        return yield* invalido("Cue WebVTT inválida");
      }
      const texto = textoCue(conteudo);
      if (texto.trim().length > 0) trechos.push(texto);
      inicioAnterior = inicio;
      encontrouCue = true;
    }
    return trechos;
  });
