import {
  carregarDemonstracao,
  lerConfiguracaoCarga,
  obrigatoria,
} from "./carga-demonstracao";

// Carga no banco hospedado, depois das migrations e com ele ainda vazio. Não
// apaga nada: para refazer, recrie o banco e aplique as migrations de novo.
const configuracao = lerConfiguracaoCarga();
const url = obrigatoria("DATABASE_URL_APP");
const urlCarga = obrigatoria("DATABASE_URL");

await carregarDemonstracao(configuracao, {
  url,
  urlCarga,
  nome: new URL(url).hostname,
});
