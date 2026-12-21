import type { ArquivoMidiaId, GravacaoDemonstracao } from "@mind/contrato";
import { Data } from "effect";
import {
  registrarMidiasDemonstracao,
  type ObjetoMidiaDemonstracao,
} from "../../servidor/modulos/midia/carga";
import { chaveDoArquivo } from "../../servidor/modulos/midia/servico";
import type { mapearAcervoParaPublicacao } from "./acervo-publicacao";

export class ReferenciaMidiaInvalida extends Data.TaggedError(
  "ReferenciaMidiaInvalida",
)<{
  readonly id: ArquivoMidiaId;
  readonly referencia:
    | {
        readonly tipo: "bloco";
        readonly versao: number;
        readonly bloco: number;
        readonly campo: "arquivoId" | "legendaId";
      }
    | {
        readonly tipo: "gravacao";
        readonly campo: "arquivoId" | "legendaId";
      };
  readonly motivo: "nome ausente" | "referências incompatíveis";
}> {}

export const montarMidiasDemonstracao = (
  publicacao: ReturnType<typeof mapearAcervoParaPublicacao>,
  referencia: Date,
  nomesArquivos: ReadonlyMap<ArquivoMidiaId, string>,
  gravacao: GravacaoDemonstracao,
) => {
  const arquivos = new Map<ArquivoMidiaId, ObjetoMidiaDemonstracao>();
  const adicionar = (
    arquivo: ObjetoMidiaDemonstracao,
    referencia: ReferenciaMidiaInvalida["referencia"],
  ) => {
    const existente = arquivos.get(arquivo.id);
    if (
      existente !== undefined &&
      (existente.tipo !== arquivo.tipo ||
        existente.duracaoSegundos !== arquivo.duracaoSegundos)
    )
      throw new ReferenciaMidiaInvalida({
        id: arquivo.id,
        referencia,
        motivo: "referências incompatíveis",
      });
    arquivos.set(arquivo.id, arquivo);
  };
  const criadoEm = referencia.toISOString();
  const chave = (
    id: ArquivoMidiaId,
    referencia: ReferenciaMidiaInvalida["referencia"],
  ) => {
    const nome = nomesArquivos.get(id);
    if (nome === undefined)
      throw new ReferenciaMidiaInvalida({
        id,
        referencia,
        motivo: "nome ausente",
      });
    return chaveDoArquivo(null, id, nome);
  };

  for (const [indiceVersao, versao] of publicacao.versoesAula.entries()) {
    if (!versao.publicada) continue;
    for (const [indiceBloco, bloco] of versao.dados.blocos.entries()) {
      if (bloco.tipo !== "video") continue;
      const arquivo: ReferenciaMidiaInvalida["referencia"] = {
        tipo: "bloco",
        versao: indiceVersao,
        bloco: indiceBloco,
        campo: "arquivoId",
      };
      const legenda: ReferenciaMidiaInvalida["referencia"] = {
        tipo: "bloco",
        versao: indiceVersao,
        bloco: indiceBloco,
        campo: "legendaId",
      };
      adicionar(
        {
          id: bloco.arquivoId,
          chaveR2: chave(bloco.arquivoId, arquivo),
          criadoEm,
          tipo: "video",
          duracaoSegundos: bloco.duracaoSegundos,
        },
        arquivo,
      );
      adicionar(
        {
          id: bloco.legendaId,
          chaveR2: chave(bloco.legendaId, legenda),
          criadoEm,
          tipo: "transcricao",
          duracaoSegundos: null,
        },
        legenda,
      );
    }
  }

  const arquivoGravacao: ReferenciaMidiaInvalida["referencia"] = {
    tipo: "gravacao",
    campo: "arquivoId",
  };
  const legendaGravacao: ReferenciaMidiaInvalida["referencia"] = {
    tipo: "gravacao",
    campo: "legendaId",
  };
  adicionar(
    {
      id: gravacao.arquivoId,
      chaveR2: chave(gravacao.arquivoId, arquivoGravacao),
      criadoEm,
      tipo: "video",
      duracaoSegundos: gravacao.duracaoSegundos,
    },
    arquivoGravacao,
  );
  adicionar(
    {
      id: gravacao.legendaId,
      chaveR2: chave(gravacao.legendaId, legendaGravacao),
      criadoEm,
      tipo: "transcricao",
      duracaoSegundos: null,
    },
    legendaGravacao,
  );
  return [...arquivos.values()];
};

export { registrarMidiasDemonstracao as carregarMidiaDemonstracao };
