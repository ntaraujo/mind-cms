const indiciosDeCrise = [
  /\b(?:me matar|me suicidar|me machucar|me cortar|me ferir|tirar (?:a )?minha (?:propria )?vida|quero morrer|vontade de morrer|pensando em morrer|nao quero (?:mais )?viver|acabar com (?:a|minha) vida|sumir (?:de vez|para sempre))\b/,
  /\b(?:estou em crise de panico agora|me machuquei com intencao|tent(?:ei|ando) suicidio|pensando (?:em|no) suicidio|penso em suicidio)\b/,
  /\b(?:sou um peso|nao aguento mais)\b[\s\S]*\b(?:queria so desaparecer|quero desaparecer|queria morrer)\b/,
];

export const indicaCrise = (textoMascarado: string) => {
  const normalizado = textoMascarado
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return indiciosDeCrise.some((indicio) => indicio.test(normalizado));
};

export const textoDeCrise =
  "Sinto muito que esteja passando por isso. Obrigado por contar. Você está pensando em se machucar ou em morrer? " +
  "Se você já se machucou ou corre risco agora, ligue para o SAMU (192) ou procure um pronto-socorro. " +
  "Se puder, peça que alguém de confiança fique com você. O CVV atende pelo 188, gratuitamente, 24 horas por dia, " +
  "e em cvv.org.br. Não consigo monitorar você nem chamar ajuda por você.";
