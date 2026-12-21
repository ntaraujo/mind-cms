import type { SeloPublico } from "@mind/contrato";
import { Data, Effect } from "effect";

import { ALTURA_IMAGEM_SELO, LARGURA_IMAGEM_SELO } from "./desenho-selo";
import { descricaoDoSelo, tituloDoSelo } from "./textos-selo";

/**
 * A página pública do selo e a imagem dela. O LinkedIn e outros leitores de
 * link não rodam JavaScript, então as tags da prévia precisam chegar no HTML.
 */
const PADRAO_SELO = /^\/selo\/([^/]+)(\/imagem\.png)?$/;

/** O trecho do endereço não é um componente de URI válido. */
class EnderecoSeloMalformado extends Data.TaggedError(
  "EnderecoSeloMalformado",
)<{
  readonly cause: unknown;
}> {}

export type CaminhoSelo =
  | { readonly tipo: "pagina"; readonly codigoSelo: string }
  | { readonly tipo: "imagem"; readonly codigoSelo: string };

export const lerCaminhoSelo = (caminho: string): CaminhoSelo | null => {
  const achado = PADRAO_SELO.exec(caminho);
  const trecho = achado?.[1];
  if (achado === null || trecho === undefined) return null;
  return Effect.runSync(
    Effect.try({
      try: () => decodeURIComponent(trecho),
      catch: (cause) => new EnderecoSeloMalformado({ cause }),
    }).pipe(
      Effect.match({
        // Endereço malformado não é selo; a interface responde como a qualquer outro.
        onFailure: (): CaminhoSelo | null => null,
        onSuccess: (codigoSelo): CaminhoSelo | null => {
          if (codigoSelo === "") return null;
          return achado[2] === undefined
            ? { tipo: "pagina", codigoSelo }
            : { tipo: "imagem", codigoSelo };
        },
      }),
    ),
  );
};

export const caminhoImagemSelo = (codigoSelo: string) =>
  `/selo/${encodeURIComponent(codigoSelo)}/imagem.png`;

const escaparAtributo = (texto: string) =>
  texto
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const meta = (chave: "property" | "name", nome: string, valor: string) =>
  `<meta ${chave}="${nome}" content="${escaparAtributo(valor)}">`;

/** As tags da prévia: com o selo, os dados dele; sem, um aviso genérico. */
export const tagsDaPrevia = (
  url: URL,
  selo: SeloPublico | null,
): { readonly titulo: string; readonly tags: string } => {
  if (selo === null) {
    const titulo = "Selo não encontrado · Trilhas";
    const descricao = "Nenhum certificado da Trilhas tem este código.";
    return {
      titulo,
      tags: [
        meta("name", "description", descricao),
        meta("property", "og:type", "website"),
        meta("property", "og:site_name", "Trilhas"),
        meta("property", "og:title", titulo),
        meta("property", "og:description", descricao),
        meta("property", "og:url", `${url.origin}${url.pathname}`),
        meta("name", "twitter:card", "summary"),
      ].join(""),
    };
  }
  const titulo = tituloDoSelo(selo);
  const descricao = descricaoDoSelo(selo);
  const imagem = `${url.origin}${caminhoImagemSelo(selo.codigoSelo)}`;
  return {
    titulo: `${selo.pessoa} · ${selo.titulo} · Trilhas`,
    tags: [
      meta("name", "description", descricao),
      meta("property", "og:type", "website"),
      meta("property", "og:site_name", "Trilhas"),
      meta("property", "og:title", titulo),
      meta("property", "og:description", descricao),
      meta("property", "og:url", `${url.origin}${url.pathname}`),
      meta("property", "og:image", imagem),
      meta("property", "og:image:type", "image/png"),
      meta("property", "og:image:width", String(LARGURA_IMAGEM_SELO)),
      meta("property", "og:image:height", String(ALTURA_IMAGEM_SELO)),
      meta("property", "og:image:alt", titulo),
      meta("name", "twitter:card", "summary_large_image"),
      meta("name", "twitter:title", titulo),
      meta("name", "twitter:description", descricao),
      meta("name", "twitter:image", imagem),
    ].join(""),
  };
};

/**
 * Põe as tags no documento que a interface entrega, sem mudar o resto: o
 * app carrega e funciona como antes. Selo inexistente responde 404.
 */
export const comPreviaDoSelo = (
  documento: Response,
  url: URL,
  selo: SeloPublico | null,
): Response => {
  const { titulo, tags } = tagsDaPrevia(url, selo);
  const headers = new Headers(documento.headers);
  headers.delete("content-length");
  headers.set("cache-control", "public, max-age=300");
  const resposta = new Response(documento.body, {
    status: selo === null ? 404 : documento.status,
    headers,
  });
  return new HTMLRewriter()
    .on("head > title", {
      element: (elemento) => {
        elemento.setInnerContent(titulo);
      },
    })
    .on("head", {
      element: (elemento) => {
        elemento.append(tags, { html: true });
      },
    })
    .transform(resposta);
};
