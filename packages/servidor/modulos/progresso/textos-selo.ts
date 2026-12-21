import type { SeloPublico } from "@mind/contrato";

// Os mesmos textos da página pública do selo (packages/ui/src/routes/selo.$codigoSelo.tsx).

const dataLonga = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

export const tipoDoSelo = (selo: SeloPublico) =>
  selo.tipo === "curso" ? "Certificado de curso" : "Certificado de jornada";

export const dataDoSelo = (selo: SeloPublico) =>
  dataLonga.format(new Date(selo.emitidoEm));

export const tituloDoSelo = (selo: SeloPublico) =>
  `${tipoDoSelo(selo)}: ${selo.pessoa} · ${selo.titulo}`;

export const descricaoDoSelo = (selo: SeloPublico) =>
  `${selo.pessoa} concluiu ${selo.tipo === "curso" ? "o curso" : "a jornada"} “${selo.titulo}” em ${dataDoSelo(selo)}. Certificado verificado pela Trilhas, selo ${selo.codigoSelo}.`;
