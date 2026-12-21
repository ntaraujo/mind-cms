import {
  FileText,
  Image,
  Lightbulb,
  MessageCircleQuestion,
  Paperclip,
  Quote,
  Video,
  type LucideIcon,
} from "lucide-react";

import {
  blocoIdSchema,
  type ArquivoMidiaId,
  type BlocoAulaPersistido,
  type BlocoId,
  type TextoRico,
} from "@mind/contrato";

/**
 * O bloco como o editor o guarda enquanto a pessoa escreve. Difere do
 * contrato só no que ainda pode faltar: texto vazio, arquivo ainda não
 * enviado, pergunta em branco. `paraContrato` diz o que falta em cada um.
 */
export type BlocoEmEdicao =
  | {
      readonly id: BlocoId;
      readonly tipo: "texto";
      readonly conteudo: TextoRico | null;
    }
  | {
      readonly id: BlocoId;
      readonly tipo: "aplique";
      readonly conteudo: TextoRico | null;
    }
  | {
      readonly id: BlocoId;
      readonly tipo: "reflita";
      readonly pergunta: string;
    }
  | {
      readonly id: BlocoId;
      readonly tipo: "citacao";
      readonly texto: string;
      readonly autoria: string;
    }
  | {
      readonly id: BlocoId;
      readonly tipo: "video";
      readonly arquivoId: ArquivoMidiaId | null;
      readonly legendaId: ArquivoMidiaId | null;
      readonly duracaoSegundos: number | null;
    }
  | {
      readonly id: BlocoId;
      readonly tipo: "imagem";
      readonly arquivoId: ArquivoMidiaId | null;
      readonly descricao: string;
      readonly legenda: string;
    }
  | {
      readonly id: BlocoId;
      readonly tipo: "material";
      readonly arquivoId: ArquivoMidiaId | null;
      readonly titulo: string;
    };

export type TipoBloco = BlocoEmEdicao["tipo"];

export interface DescricaoTipo {
  readonly tipo: TipoBloco;
  readonly rotulo: string;
  readonly descricao: string;
  readonly Icone: LucideIcon;
}

const porTipo: Readonly<Record<TipoBloco, DescricaoTipo>> = {
  texto: {
    tipo: "texto",
    rotulo: "Texto",
    descricao: "Parágrafos, títulos e listas.",
    Icone: FileText,
  },
  video: {
    tipo: "video",
    rotulo: "Vídeo",
    descricao: "MP4 com legenda em WebVTT.",
    Icone: Video,
  },
  imagem: {
    tipo: "imagem",
    rotulo: "Imagem",
    descricao: "Com descrição para quem não enxerga.",
    Icone: Image,
  },
  aplique: {
    tipo: "aplique",
    rotulo: "Aplique isso",
    descricao: "Uma atividade para levar ao trabalho.",
    Icone: Lightbulb,
  },
  reflita: {
    tipo: "reflita",
    rotulo: "Reflita",
    descricao: "Pergunta para a reflexão privada.",
    Icone: MessageCircleQuestion,
  },
  citacao: {
    tipo: "citacao",
    rotulo: "Citação",
    descricao: "Uma frase em destaque, com autoria.",
    Icone: Quote,
  },
  material: {
    tipo: "material",
    rotulo: "Material",
    descricao: "Um arquivo para baixar.",
    Icone: Paperclip,
  },
};

/** Os tipos de bloco, na ordem em que aparecem para inserir. */
export const tiposDeBloco: readonly DescricaoTipo[] = [
  porTipo.texto,
  porTipo.video,
  porTipo.imagem,
  porTipo.aplique,
  porTipo.reflita,
  porTipo.citacao,
  porTipo.material,
];

export const descricaoDoTipo = (tipo: TipoBloco): DescricaoTipo =>
  porTipo[tipo];

export const paraEdicao = (bloco: BlocoAulaPersistido): BlocoEmEdicao => {
  switch (bloco.tipo) {
    case "texto":
    case "aplique":
      return { id: bloco.id, tipo: bloco.tipo, conteudo: bloco.conteudo };
    case "reflita":
      return { id: bloco.id, tipo: "reflita", pergunta: bloco.pergunta };
    case "citacao":
      return {
        id: bloco.id,
        tipo: "citacao",
        texto: bloco.texto,
        autoria: bloco.autoria,
      };
    case "video":
      return {
        id: bloco.id,
        tipo: "video",
        arquivoId: bloco.arquivoId,
        legendaId: bloco.legendaId,
        duracaoSegundos: bloco.duracaoSegundos,
      };
    case "imagem":
      return {
        id: bloco.id,
        tipo: "imagem",
        arquivoId: bloco.arquivoId,
        descricao: bloco.descricao,
        legenda: bloco.legenda === null ? "" : bloco.legenda,
      };
    case "material":
      return {
        id: bloco.id,
        tipo: "material",
        arquivoId: bloco.arquivoId,
        titulo: bloco.titulo,
      };
  }
};

/** Um bloco novo, vazio, do tipo pedido; `null` só se o id não formar. */
export const novoBloco = (tipo: TipoBloco): BlocoEmEdicao | null => {
  const id = blocoIdSchema.safeParse(crypto.randomUUID());
  if (!id.success) return null;
  switch (tipo) {
    case "texto":
    case "aplique":
      return { id: id.data, tipo, conteudo: null };
    case "reflita":
      return { id: id.data, tipo, pergunta: "" };
    case "citacao":
      return { id: id.data, tipo, texto: "", autoria: "" };
    case "video":
      return {
        id: id.data,
        tipo,
        arquivoId: null,
        legendaId: null,
        duracaoSegundos: null,
      };
    case "imagem":
      return { id: id.data, tipo, arquivoId: null, descricao: "", legenda: "" };
    case "material":
      return { id: id.data, tipo, arquivoId: null, titulo: "" };
  }
};

/** O mesmo bloco com outro id, para duplicar. */
export const duplicar = (bloco: BlocoEmEdicao): BlocoEmEdicao | null => {
  const id = blocoIdSchema.safeParse(crypto.randomUUID());
  return id.success ? { ...bloco, id: id.data } : null;
};

export interface Pendencia {
  readonly blocoId: BlocoId;
  readonly mensagem: string;
}

/**
 * Monta os blocos do contrato a partir do que está na tela, ou diz o que
 * falta em cada bloco para salvar. Não há regra além do que o contrato exige.
 */
export const paraContrato = (
  blocos: readonly BlocoEmEdicao[],
):
  | { readonly ok: true; readonly blocos: readonly BlocoAulaPersistido[] }
  | { readonly ok: false; readonly pendencias: readonly Pendencia[] } => {
  const prontos: BlocoAulaPersistido[] = [];
  const pendencias: Pendencia[] = [];
  const falta = (bloco: BlocoEmEdicao, mensagem: string) =>
    pendencias.push({ blocoId: bloco.id, mensagem });
  for (const bloco of blocos) {
    switch (bloco.tipo) {
      case "texto":
      case "aplique":
        if (bloco.conteudo === null) {
          falta(bloco, "Escreva o texto ou remova o bloco.");
          break;
        }
        prontos.push({
          id: bloco.id,
          tipo: bloco.tipo,
          conteudo: bloco.conteudo,
        });
        break;
      case "reflita":
        if (bloco.pergunta.trim() === "") {
          falta(bloco, "Escreva a pergunta de reflexão.");
          break;
        }
        prontos.push({
          id: bloco.id,
          tipo: "reflita",
          pergunta: bloco.pergunta.trim(),
        });
        break;
      case "citacao":
        if (bloco.texto.trim() === "" || bloco.autoria.trim() === "") {
          falta(bloco, "A citação precisa do texto e da autoria.");
          break;
        }
        prontos.push({
          id: bloco.id,
          tipo: "citacao",
          texto: bloco.texto.trim(),
          autoria: bloco.autoria.trim(),
        });
        break;
      case "video":
        if (
          bloco.arquivoId === null ||
          bloco.legendaId === null ||
          bloco.duracaoSegundos === null
        ) {
          falta(bloco, "O vídeo precisa do arquivo MP4 e da legenda.");
          break;
        }
        prontos.push({
          id: bloco.id,
          tipo: "video",
          arquivoId: bloco.arquivoId,
          legendaId: bloco.legendaId,
          duracaoSegundos: bloco.duracaoSegundos,
        });
        break;
      case "imagem":
        if (bloco.arquivoId === null || bloco.descricao.trim() === "") {
          falta(bloco, "A imagem precisa do arquivo e da descrição.");
          break;
        }
        prontos.push({
          id: bloco.id,
          tipo: "imagem",
          arquivoId: bloco.arquivoId,
          descricao: bloco.descricao.trim(),
          legenda: bloco.legenda.trim() === "" ? null : bloco.legenda.trim(),
        });
        break;
      case "material":
        if (bloco.arquivoId === null || bloco.titulo.trim() === "") {
          falta(bloco, "O material precisa do arquivo e do título.");
          break;
        }
        prontos.push({
          id: bloco.id,
          tipo: "material",
          arquivoId: bloco.arquivoId,
          titulo: bloco.titulo.trim(),
        });
        break;
    }
  }
  if (pendencias.length > 0) return { ok: false, pendencias };
  if (prontos.length === 0)
    return {
      ok: false,
      pendencias: [],
    };
  return { ok: true, blocos: prontos };
};

/** Um resumo de uma linha do bloco, para o índice da aula. */
export const resumoDoBloco = (bloco: BlocoEmEdicao): string => {
  switch (bloco.tipo) {
    case "texto":
    case "aplique": {
      if (bloco.conteudo === null) return "Vazio";
      const primeiro = bloco.conteudo[0];
      if (primeiro === undefined) return "Vazio";
      if (primeiro.tipo !== "lista")
        return primeiro.trechos.map((trecho) => trecho.texto).join("");
      const item = primeiro.itens[0];
      return item === undefined
        ? "Lista"
        : item.map((trecho) => trecho.texto).join("");
    }
    case "reflita":
      return bloco.pergunta === "" ? "Pergunta em branco" : bloco.pergunta;
    case "citacao":
      return bloco.texto === "" ? "Citação em branco" : bloco.texto;
    case "video":
      return bloco.arquivoId === null ? "Sem arquivo" : "Vídeo anexado";
    case "imagem":
      return bloco.descricao === "" ? "Sem descrição" : bloco.descricao;
    case "material":
      return bloco.titulo === "" ? "Sem título" : bloco.titulo;
  }
};
