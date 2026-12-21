import type {
  ContextoAutenticado,
  EntradaCargaMidiaLocal,
} from "@mind/contrato";
import { Redacted, Schema } from "effect";
import { registrarMidiasDemonstracao } from "../../modulos/midia/carga";
import { credenciaisR2 } from "../../modulos/midia/r2";
import { criarArmazenamentoR2Carga } from "../../modulos/midia/r2-carga";
import type { BancoComContexto } from "../banco/servico";

export const prepararArmazenamentoMidiaLocal = (credenciais: string) => {
  const configuracao = Schema.decodeUnknownExit(credenciaisR2)(credenciais);
  if (configuracao._tag === "Failure")
    throw new Error("MIDIA_UPLOAD inválido", {
      cause: Redacted.make(configuracao.cause),
    });
  return criarArmazenamentoR2Carga(credenciais);
};

export const criarComposicaoCargaMidiaLocal =
  (
    banco: BancoComContexto,
    armazenamento: ReturnType<typeof prepararArmazenamentoMidiaLocal>,
    plataforma: ContextoAutenticado,
  ) =>
  (arquivos: EntradaCargaMidiaLocal) =>
    registrarMidiasDemonstracao(banco, armazenamento, plataforma, arquivos);
