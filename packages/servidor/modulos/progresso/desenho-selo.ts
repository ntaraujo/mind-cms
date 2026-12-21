import type { SeloPublico } from "@mind/contrato";

import { dataDoSelo, tipoDoSelo } from "./textos-selo";

/** Tamanho que o LinkedIn usa para a imagem da prévia. */
export const LARGURA_IMAGEM_SELO = 1200;
export const ALTURA_IMAGEM_SELO = 627;

// As cores do cartão do selo na interface (docs/design.md).
const cor = {
  dark: "#13131a",
  light: "#ffffff",
  cinza100: "#e3e3ed",
  cinza300: "#2c2d3d",
  coral: "#ff7057",
  verde: "#68ee95",
} as const;

const escaparXml = (texto: string) =>
  texto
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

/**
 * O SVG não quebra linha sozinho: as palavras vão para no máximo `linhas`
 * linhas de até `porLinha` caracteres, e o que sobra termina em reticências.
 */
const quebrar = (texto: string, porLinha: number, linhas: number) => {
  const resultado: string[] = [];
  let atual = "";
  for (const palavra of texto.split(/\s+/).filter((p) => p.length > 0)) {
    const tentativa = atual === "" ? palavra : `${atual} ${palavra}`;
    if (tentativa.length <= porLinha) {
      atual = tentativa;
      continue;
    }
    if (atual !== "") resultado.push(atual);
    atual = palavra;
  }
  if (atual !== "") resultado.push(atual);
  const cabem = resultado
    .slice(0, linhas)
    .map((linha) =>
      linha.length > porLinha ? `${linha.slice(0, porLinha - 1)}…` : linha,
    );
  const ultima = cabem.at(-1);
  if (resultado.length > linhas && ultima !== undefined) {
    cabem[cabem.length - 1] =
      `${ultima.slice(0, Math.max(0, porLinha - 1)).trimEnd()}…`;
  }
  return cabem;
};

/** O cartão escuro da página do selo, desenhado para a prévia. */
export const svgDoSelo = (selo: SeloPublico) => {
  const pessoa = quebrar(selo.pessoa, 26, 1);
  const titulo = quebrar(selo.titulo, 44, 2);
  const linhasTitulo = titulo
    .map(
      (linha, indice) =>
        `<text x="72" y="${430 + indice * 50}" font-size="42" font-weight="900" fill="${cor.light}">${escaparXml(linha)}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGURA_IMAGEM_SELO}" height="${ALTURA_IMAGEM_SELO}" viewBox="0 0 ${LARGURA_IMAGEM_SELO} ${ALTURA_IMAGEM_SELO}" font-family="Inter">
  <rect width="100%" height="100%" fill="${cor.dark}"/>
  <circle cx="1120" cy="40" r="210" fill="${cor.coral}" fill-opacity="0.9"/>
  <circle cx="70" cy="720" r="110" fill="none" stroke="${cor.cinza300}" stroke-width="36"/>
  <rect x="72" y="60" width="48" height="48" rx="14" fill="${cor.light}"/>
  <circle cx="96" cy="84" r="8" fill="${cor.coral}"/>
  <text x="136" y="96" font-size="32" font-weight="900" fill="${cor.light}">Trilhas</text>
  <text x="72" y="188" font-size="20" font-weight="500" letter-spacing="2" fill="${cor.cinza100}">${escaparXml(tipoDoSelo(selo).toUpperCase())}</text>
  <text x="72" y="236" font-size="24" font-weight="500" fill="${cor.cinza100}">Certificamos que</text>
  <text x="72" y="314" font-size="64" font-weight="900" fill="${cor.light}">${escaparXml(pessoa.join(""))}</text>
  <text x="72" y="368" font-size="24" font-weight="500" fill="${cor.cinza100}">concluiu ${selo.tipo === "curso" ? "o curso" : "a jornada"}</text>
  ${linhasTitulo}
  <line x1="72" y1="530" x2="1128" y2="530" stroke="${cor.cinza300}" stroke-width="2"/>
  <text x="72" y="580" font-size="22" font-weight="500" fill="${cor.cinza100}">Emitido em ${escaparXml(dataDoSelo(selo))}</text>
  <circle cx="852" cy="572" r="13" fill="${cor.verde}"/>
  <path d="M845 572 l5 5 l9 -10" fill="none" stroke="${cor.dark}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="1128" y="580" font-size="22" font-weight="900" text-anchor="end" fill="${cor.verde}">Verificado pela Trilhas</text>
</svg>`;
};
