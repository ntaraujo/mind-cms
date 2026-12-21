import { criarRotaAgregadosBemEstar } from "../../modulos/bem-estar/rotas";
import { criarLeitorBemEstarLigado } from "../../modulos/configuracao/bem-estar";
import type { criarServicoBanco } from "../banco/servico";
import type { ResolvedorContextos } from "./contexto";

export const criarComposicaoAgregadosBemEstar = (
  resolver: ResolvedorContextos,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
) =>
  criarRotaAgregadosBemEstar(
    resolver,
    abrirBanco,
    criarLeitorBemEstarLigado(abrirBanco),
  );
