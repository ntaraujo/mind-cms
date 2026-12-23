import type { BancoComContexto } from "../../src/banco/servico";
import { criarAcoesProgresso, type DependenciasAcoesProgresso } from "./acoes";
import {
  criarLerProgressoAdmin,
  type DependenciasAdministracaoProgresso,
} from "./administracao";
import {
  criarLerAula,
  criarLerCurso,
  type DependenciasLeituraProgresso,
} from "./leitura";
import { criarMatricular } from "./matricula";
import { criarDefinirMetaSemanal } from "./meta";
import {
  criarLerMeuProgresso,
  criarLerMinhasReflexoes,
  type DependenciasMeuProgresso,
} from "./meu";
import type { OperacoesProgresso } from "./portas";
import { criarEnviarReflexao, type DependenciasReflexao } from "./reflexao";
import { criarLerProgressoRecomendacao } from "./recomendacao";
import { criarLerSelo, type LeituraPublicaSelo } from "./selo";
import type { Effect } from "effect";

export interface DependenciasComposicaoProgresso {
  readonly abrirBanco: Effect.Effect<BancoComContexto>;
  readonly abrirBancoSerializable: DependenciasAcoesProgresso["abrirBanco"];
  readonly curso: DependenciasLeituraProgresso["curso"];
  readonly cursos: DependenciasLeituraProgresso["cursos"];
  readonly aulaPublicada: Parameters<typeof criarLerAula>[1];
  readonly limiteVideo: DependenciasLeituraProgresso["limiteVideo"];
  readonly configuracaoMeuProgresso: DependenciasMeuProgresso["configuracaoMeuProgresso"];
  readonly origemAula: DependenciasAcoesProgresso["origemAula"];
  readonly conclusao: DependenciasAcoesProgresso["conclusao"];
  readonly aulaReflexao: DependenciasReflexao["aula"];
  readonly mascarar: DependenciasReflexao["mascarar"];
  readonly verificarVinculo: DependenciasAdministracaoProgresso["verificarVinculo"];
  readonly selo: LeituraPublicaSelo;
}

export const criarOperacoesProgresso = (
  dependencias: DependenciasComposicaoProgresso,
) => {
  const leitura = {
    abrirBanco: dependencias.abrirBanco,
    curso: dependencias.curso,
    cursos: dependencias.cursos,
    limiteVideo: dependencias.limiteVideo,
  };
  const acoes = criarAcoesProgresso({
    abrirBanco: dependencias.abrirBancoSerializable,
    origemAula: dependencias.origemAula,
    limiteVideo: dependencias.limiteVideo,
    conclusao: dependencias.conclusao,
  });
  return {
    matricular: criarMatricular({
      ...leitura,
      abrirBanco: dependencias.abrirBancoSerializable,
    }),
    meu: criarLerMeuProgresso({
      ...leitura,
      configuracaoMeuProgresso: dependencias.configuracaoMeuProgresso,
    }),
    minhasReflexoes: criarLerMinhasReflexoes(leitura),
    paraRecomendacao: criarLerProgressoRecomendacao(dependencias.abrirBanco),
    doAluno: criarLerProgressoAdmin({
      ...leitura,
      verificarVinculo: dependencias.verificarVinculo,
    }),
    doCurso: criarLerCurso(leitura),
    daAula: criarLerAula(
      dependencias.abrirBanco,
      dependencias.aulaPublicada,
      dependencias.limiteVideo,
    ),
    ...acoes,
    enviarReflexao: criarEnviarReflexao({
      abrirBanco: dependencias.abrirBanco,
      aula: dependencias.aulaReflexao,
      mascarar: dependencias.mascarar,
    }),
    definirMetaSemanal: criarDefinirMetaSemanal(dependencias.abrirBanco),
    selo: criarLerSelo(dependencias.selo),
  } satisfies OperacoesProgresso;
};
