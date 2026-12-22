import type { CategoriaDadoPessoal, MascararTextoSaida } from "./privacidade";

const somenteDigitos = (valor: string) => valor.replace(/\D/g, "");

const todosDigitosIguais = (digitos: string) => /^(\d)\1+$/.test(digitos);

const calcularDigito = (digitos: string, pesos: ReadonlyArray<number>) => {
  let soma = 0;
  for (const [indice, peso] of pesos.entries()) {
    soma += (digitos.charCodeAt(indice) - 48) * peso;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
};

const pesosCpfPrimeiro = [10, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const pesosCpfSegundo = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const pesosCnpjPrimeiro = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const pesosCnpjSegundo = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;

const cpfValido = (valor: string) => {
  const digitos = somenteDigitos(valor);
  if (digitos.length !== 11 || todosDigitosIguais(digitos)) {
    return false;
  }
  return (
    calcularDigito(digitos, pesosCpfPrimeiro) === digitos.charCodeAt(9) - 48 &&
    calcularDigito(digitos, pesosCpfSegundo) === digitos.charCodeAt(10) - 48
  );
};

const cnpjValido = (valor: string) => {
  const digitos = valor.replace(/[./-]/g, "").toUpperCase();
  if (digitos.length !== 14 || todosDigitosIguais(digitos)) {
    return false;
  }
  return (
    calcularDigito(digitos, pesosCnpjPrimeiro) ===
      digitos.charCodeAt(12) - 48 &&
    calcularDigito(digitos, pesosCnpjSegundo) === digitos.charCodeAt(13) - 48
  );
};

const regexEmail =
  /(?:"(?:[^"\\\r\n]|\\[^\r\n])+"|(?<![\p{L}\p{M}\p{N}.!#$%&'*+/=?^_`{|}~-])[\p{L}\p{M}\p{N}.!#$%&'*+/=?^_`{|}~-]+)@(?:[\p{L}\p{M}\p{N}-]+\.)+[\p{L}\p{M}]{2,}(?![\p{L}\p{M}\p{N}-]|\.[\p{L}\p{M}\p{N}-])/gu;
const regexCnpj =
  /(?<![A-Za-z0-9])[A-Za-z0-9]{2}\.?[A-Za-z0-9]{3}\.?[A-Za-z0-9]{3}\/?[A-Za-z0-9]{4}-?\d{2}(?![A-Za-z0-9])/g;
const regexCpf = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
const regexTelefone =
  /(?<![0-9A-Za-z])(?:\+?55[\s.-]?)?(?:\([1-9][0-9]\)|[1-9][0-9])[\s.-]?(?:9[0-9]{4}|[2-5][0-9]{3})[\s.-]?[0-9]{4}(?![0-9A-Za-z])/g;

const atribuicao = String.raw`["']?\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|senha|password|token|chave)\b['"]?[ \t]*[:=][ \t]*`;
const valorEntreAspas = String.raw`(?:"(?:[^"\\]|\\[\s\S])+(?:"|\\?$)|'(?:[^'\\]|\\[\s\S])+(?:'|\\?$))`;
const proximaAtribuicao = String.raw`${atribuicao}(?:${valorEntreAspas}|[^\s"'])`;
const bearer = String.raw`\bBearer\s+[A-Za-z0-9._~+/=-]+`;
const proximaCredencial = String.raw`(?:${proximaAtribuicao}|${bearer})`;
const valorSemAspas = String.raw`[^\s"']\S*?(?=\s|$|${proximaCredencial})`;

const regexChaves = [
  /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z]+ )?PRIVATE KEY-----|$)/g,
  new RegExp(
    String.raw`${atribuicao}(?:Bearer\s+(?!${proximaCredencial}))?(?:${valorEntreAspas}|${valorSemAspas})`,
    "gi",
  ),
  new RegExp(bearer, "gi"),
  /(?<![A-Za-z0-9_])mind_[A-Za-z0-9_-]{9,}/g,
  /(?<![A-Za-z0-9_])mock_[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}/gi,
  /(?<![A-Za-z0-9_-])(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{10,}/g,
  /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{16,}/g,
  /(?<![A-Za-z0-9_])gh[pousr]_[A-Za-z0-9]{20,}/g,
  /(?<![A-Za-z0-9_])github_pat_[A-Za-z0-9_]{20,}/g,
  /(?<![A-Za-z0-9_-])x(?:ox[baprs]|app)-[A-Za-z0-9-]{10,}/g,
  /(?<![A-Za-z0-9])(?:AKIA|ASIA)[0-9A-Z]{16}(?![A-Za-z0-9])/g,
  /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g,
  /(?<![0-9A-Fa-f])[0-9A-Fa-f]{32,}(?![0-9A-Fa-f])/g,
];

interface Intervalo {
  inicio: number;
  fim: number;
  categoria: CategoriaDadoPessoal;
}

const tarjas = {
  chaves_segredos: "[CHAVE]",
  email: "[E-MAIL]",
  cnpj: "[CNPJ]",
  cpf: "[CPF]",
  telefone: "[TELEFONE]",
  nome: "[NOME]",
  endereco: "[ENDEREÇO]",
  relato_saude: "[SAÚDE]",
} satisfies Record<CategoriaDadoPessoal, string>;

const prioridade = Object.keys(tarjas);

export const aplicarMascaramentoComEntidades = (
  entrada: string,
  entidades: readonly Intervalo[],
) => {
  const intervalos = entidades.map((entidade) => ({ ...entidade }));
  const localizar = (
    categoria: CategoriaDadoPessoal,
    padrao: RegExp,
    identificadorValido: (trecho: string) => boolean,
  ) => {
    for (const trecho of entrada.matchAll(padrao)) {
      if (!identificadorValido(trecho[0])) continue;
      intervalos.push({
        inicio: trecho.index,
        fim: trecho.index + trecho[0].length,
        categoria,
      });
    }
  };

  const formatoSuficiente = () => true;
  for (const padrao of regexChaves) {
    localizar("chaves_segredos", padrao, formatoSuficiente);
  }
  localizar("email", regexEmail, formatoSuficiente);
  localizar("cnpj", regexCnpj, cnpjValido);
  localizar("cpf", regexCpf, cpfValido);
  localizar("telefone", regexTelefone, formatoSuficiente);

  const unidos: Intervalo[] = [];
  for (const atual of intervalos.sort((a, b) => a.inicio - b.inicio)) {
    const anterior = unidos.at(-1);
    if (anterior === undefined || anterior.fim <= atual.inicio) {
      unidos.push(atual);
      continue;
    }
    anterior.fim = Math.max(anterior.fim, atual.fim);
    if (
      prioridade.indexOf(atual.categoria) <
      prioridade.indexOf(anterior.categoria)
    )
      anterior.categoria = atual.categoria;
  }

  let texto = "";
  let cursor = 0;
  const contagens = new Map<CategoriaDadoPessoal, number>();
  for (const { inicio, fim, categoria } of unidos) {
    texto += entrada.slice(cursor, inicio) + tarjas[categoria];
    cursor = fim;
    const anteriores = contagens.get(categoria);
    contagens.set(categoria, anteriores === undefined ? 1 : anteriores + 1);
  }

  const ordenadas = new Map(
    [...contagens].sort(
      ([a], [b]) => prioridade.indexOf(a) - prioridade.indexOf(b),
    ),
  );
  const saida: MascararTextoSaida = {
    texto: texto + entrada.slice(cursor),
    tiposMascarados: [...ordenadas.keys()],
  };
  return { saida, contagens: ordenadas };
};

export const aplicarMascaramento = (entrada: string) =>
  aplicarMascaramentoComEntidades(entrada, []);
