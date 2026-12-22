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
  /(?<![\p{L}\p{M}\p{N}._%+\x27-])[\p{L}\p{M}\p{N}._%+\x27-]+@(?:[\p{L}\p{M}\p{N}-]+\.)+[\p{L}\p{M}]{2,}(?![\p{L}\p{M}\p{N}-]|\.[\p{L}\p{M}\p{N}-])/gu;
const regexCnpj =
  /(?<![A-Za-z0-9])[A-Za-z0-9]{2}\.?[A-Za-z0-9]{3}\.?[A-Za-z0-9]{3}\/?[A-Za-z0-9]{4}-?\d{2}(?![A-Za-z0-9])/g;
const regexCpf = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
const regexTelefone =
  /(?<![0-9A-Za-z])(?:\+?55[\s.-]?)?(?:\([1-9][0-9]\)|[1-9][0-9])[\s.-]?(?:9[0-9]{4}|[2-5][0-9]{3})[\s.-]?[0-9]{4}(?![0-9A-Za-z])/g;

const atribuicao = String.raw`["']?\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|senha|password|token|chave)\b['"]?[ \t]*[:=][ \t]*`;
const valorEntreAspas = String.raw`(?:"(?:[^"\\\r\n]|\\[^\r\n])+"|'(?:[^'\\\r\n]|\\[^\r\n])+')`;
const proximaAtribuicao = String.raw`${atribuicao}(?:${valorEntreAspas}|[^\s"'])`;
const bearer = String.raw`\bBearer\s+[A-Za-z0-9._~+/=-]+`;
const proximaCredencial = String.raw`(?:${proximaAtribuicao}|${bearer})`;
const inicioSemAspas = String.raw`(?:${regexTelefone.source}|[^\s"'])`;
const restanteSemAspas = String.raw`(?:${regexTelefone.source}|\S)*?`;
const valorSemAspas = String.raw`${inicioSemAspas}${restanteSemAspas}(?=\s|$|${proximaCredencial})`;

const regexChaves = [
  /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----(?:\r?\n[\t A-Za-z0-9+/=]+)+\r?\n-----END (?:[A-Z]+ )?PRIVATE KEY-----/g,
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

export const aplicarMascaramento = (entrada: string) => {
  let texto = entrada;
  const contagens = new Map<CategoriaDadoPessoal, number>();

  const substituir = (
    categoria: CategoriaDadoPessoal,
    padrao: RegExp,
    tarja: string,
    identificadorValido: (trecho: string) => boolean,
  ) => {
    texto = texto.replace(padrao, (trecho: string) => {
      if (!identificadorValido(trecho)) return trecho;
      const anteriores = contagens.get(categoria);
      contagens.set(categoria, anteriores === undefined ? 1 : anteriores + 1);
      return tarja;
    });
  };

  const formatoSuficiente = () => true;
  for (const padrao of regexChaves) {
    substituir("chaves_segredos", padrao, "[CHAVE]", formatoSuficiente);
  }
  substituir("email", regexEmail, "[E-MAIL]", formatoSuficiente);
  substituir("cnpj", regexCnpj, "[CNPJ]", cnpjValido);
  substituir("cpf", regexCpf, "[CPF]", cpfValido);
  substituir("telefone", regexTelefone, "[TELEFONE]", formatoSuficiente);

  const saida: MascararTextoSaida = {
    texto,
    tiposMascarados: [...contagens.keys()],
  };
  return { saida, contagens };
};
