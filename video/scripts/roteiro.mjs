// Gera ROTEIRO.md a partir de roteiro.json e mostra a contagem de caracteres.
// Uso: npm run roteiro

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const roteiro = JSON.parse(readFileSync(join(raiz, "roteiro.json"), "utf8"));
const titulos = {
  abertura: "Abertura",
  aluna: "Marina, aluna na Lumen Energia",
  admin: "Renata, admin da Lumen Energia",
  plataforma: "Laura, equipe da plataforma",
  fechamento: "Fechamento",
};
const tempo = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const estimativa = (c) => [...c.narracao].length / roteiro.caracteresPorSegundo + roteiro.folgaSegundos;

let total = 0;
let caracteres = 0;
let perfil = "";
const linhas = [];
for (const [i, c] of roteiro.cenas.entries()) {
  if (c.perfil !== perfil) {
    perfil = c.perfil;
    linhas.push(`\n## ${titulos[perfil] ?? perfil}\n`);
  }
  const n = [...c.narracao].length;
  linhas.push(
    `### ${i + 1}. ${c.rotulo} (\`${c.id}\`, ${tempo(total)}, ${n} caracteres)\n`,
    `**Tela:** ${c.tela}\n`,
    `**Narração:** ${c.narracao}\n`,
  );
  total += estimativa(c);
  caracteres += n;
}

writeFileSync(
  join(raiz, "ROTEIRO.md"),
  `# ${roteiro.titulo}

Gerado de \`roteiro.json\` por \`npm run roteiro\`. Edite o JSON, não este arquivo.

- **Cenas:** ${roteiro.cenas.length}
- **Narração:** ${caracteres} caracteres
- **Duração prevista:** cerca de ${tempo(total)}, a ${roteiro.caracteresPorSegundo} caracteres por segundo de fala, mais ${roteiro.folgaSegundos} s de respiro por cena. Com a narração gerada, a montagem usa a duração real de cada áudio.
${linhas.join("\n")}`,
);
console.log(`${roteiro.cenas.length} cenas, ${caracteres} caracteres, cerca de ${tempo(total)}. ROTEIRO.md atualizado.`);
