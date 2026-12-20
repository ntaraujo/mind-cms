import type { AulaPersistida, AulaPublicada, BlocoAula } from "./conteudo";
import {
  pedirUrlLeituraSaidaSchema,
  type ArquivoMidiaId,
  type PedirUrlLeituraSaida,
  type TipoMidia,
} from "./midia";

export interface ReferenciaMidiaDaAula {
  readonly arquivoId: ArquivoMidiaId;
  readonly tipo: TipoMidia;
}

/** Retém o tipo esperado para Mídia validar a propriedade de cada ID. */
export const referenciasMidiaDaAula = (aula: AulaPersistida) => {
  const referencias: ReferenciaMidiaDaAula[] = [];
  const usados = new Map<ArquivoMidiaId, Set<TipoMidia>>();
  const registrar = (arquivoId: ArquivoMidiaId, tipo: TipoMidia) => {
    let tipos = usados.get(arquivoId);
    if (tipos === undefined) {
      tipos = new Set();
      usados.set(arquivoId, tipos);
    }
    if (tipos.has(tipo)) return;
    tipos.add(tipo);
    referencias.push({ arquivoId, tipo });
  };
  for (const bloco of aula.blocos) {
    switch (bloco.tipo) {
      case "video":
        registrar(bloco.arquivoId, "video");
        registrar(bloco.legendaId, "transcricao");
        break;
      case "imagem":
        registrar(bloco.arquivoId, "imagem");
        break;
      case "material":
        registrar(bloco.arquivoId, "anexo");
        break;
      default:
        break;
    }
  }
  return referencias;
};

export type ProjecaoAulaComMidia =
  | { readonly estado: "disponivel"; readonly aula: AulaPublicada }
  | { readonly estado: "midia_indisponivel" };

/**
 * Resolve somente URLs produzidas e autorizadas por Mídia nesta sessão.
 * Não adivinha URL e não entrega uma aula parcialmente projetada.
 */
export const projetarAulaComMidia = (
  aula: AulaPersistida,
  leituras: ReadonlyMap<ArquivoMidiaId, PedirUrlLeituraSaida>,
  agoraMs: number,
): ProjecaoAulaComMidia => {
  const blocos: BlocoAula[] = [];
  const lerUrl = (arquivoId: ArquivoMidiaId): string | null => {
    const leitura = pedirUrlLeituraSaidaSchema.safeParse(
      leituras.get(arquivoId),
    );
    if (!leitura.success || Date.parse(leitura.data.expiraEm) <= agoraMs)
      return null;
    return leitura.data.urlLeitura;
  };
  for (const bloco of aula.blocos) {
    switch (bloco.tipo) {
      case "video": {
        const { arquivoId, legendaId, ...dados } = bloco;
        const url = lerUrl(arquivoId);
        const legendasUrl = lerUrl(legendaId);
        if (url === null || legendasUrl === null)
          return { estado: "midia_indisponivel" };
        blocos.push({ ...dados, url, legendasUrl });
        break;
      }
      case "imagem":
      case "material": {
        const { arquivoId, ...dados } = bloco;
        const url = lerUrl(arquivoId);
        if (url === null) return { estado: "midia_indisponivel" };
        blocos.push({ ...dados, url });
        break;
      }
      default:
        blocos.push(bloco);
    }
  }
  return { estado: "disponivel", aula: { ...aula, blocos } };
};
