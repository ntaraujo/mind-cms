import type { DadosDocumentoApoio } from "@mind/contrato";
import { textoRicoDe } from "./markdown";
import type { ArquivosConteudo } from "./catalogo";

const tiposDocumento = new Map<string, DadosDocumentoApoio["tipo"]>([
  ["faq-da-plataforma", "faq"],
  ["glossario-dos-conceitos", "glossario"],
  ["politica-de-privacidade-em-linguagem-simples", "politica"],
  ["protocolo-de-crise", "protocolo_crise"],
]);

/** Uma única interpretação do corpus autoral para preview e seed local. */
export const lerDocumentosAutorais = (arquivos: ArquivosConteudo) =>
  [...arquivos].flatMap(([caminho, texto]) => {
    if (!caminho.startsWith("documentos/") || !caminho.endsWith(".md"))
      return [];
    const slug = caminho.slice("documentos/".length, -".md".length);
    const tipo = tiposDocumento.get(slug);
    if (tipo === undefined)
      throw new Error(`Documento sem tipo no seed: ${caminho}`);
    const partes = /^# (.+)\r?\n([\s\S]*)$/.exec(texto);
    const titulo = partes?.[1];
    const corpo = partes?.[2];
    if (titulo === undefined || corpo === undefined)
      throw new Error(`Documento sem título: ${caminho}`);
    const dados: DadosDocumentoApoio = {
      tipo,
      titulo,
      conteudo: textoRicoDe(corpo.replace(/^## /gm, "### ")),
    };
    return [{ slug, dados }];
  });
