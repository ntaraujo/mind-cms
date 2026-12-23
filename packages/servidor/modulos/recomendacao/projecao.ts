import type {
  ContextoAutenticado,
  InicioAluno,
  UsuarioId,
} from "@mind/contrato";
import { Cause, Effect } from "effect";

import {
  FalhaBloqueioBanco,
  type BancoComContexto,
  type ErroBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import {
  decidirRecomendacao,
  type CursoRecomendacao,
  type DadosRecomendacao,
} from "@mind/contrato";
import { FalhaDependenciaRecomendacao, PrazoRecomendacao } from "./erros";
import { lerPerfil, lerRegras, lerSinais } from "./repositorio";

/** O que a decisão lê de outros módulos, sem o que só o Início mostra. */
export interface FonteDecisaoRecomendacao {
  readonly cursos: readonly CursoRecomendacao[];
  readonly obrigatorios: DadosRecomendacao["obrigatorios"];
  readonly prioridades: DadosRecomendacao["prioridades"];
  readonly iniciados: ReadonlySet<CursoRecomendacao["cursoId"]>;
  readonly concluidos: ReadonlySet<CursoRecomendacao["cursoId"]>;
}

export interface FontesRecomendacao {
  /** O que a decisão lê, mais o "continuar" e o próximo evento do Início. */
  readonly ler: (
    ator: ContextoAutenticado,
    usuarioId: UsuarioId,
  ) => Effect.Effect<
    FonteDecisaoRecomendacao & {
      readonly continuar: InicioAluno["continuar"];
      readonly proximoEvento: InicioAluno["proximoEvento"];
    },
    Error
  >;
  /** Só o que a decisão lê: basta para a ordem do catálogo. */
  readonly lerDecisao: (
    ator: ContextoAutenticado,
    usuarioId: UsuarioId,
  ) => Effect.Effect<FonteDecisaoRecomendacao, Error>;
  readonly lerLembreteTitular: (
    ator: ContextoAutenticado,
  ) => Effect.Effect<InicioAluno["lembreteReflexao"], Error>;
  readonly alunoAtivo: (
    ator: ContextoAutenticado,
    usuarioId: UsuarioId,
  ) => Effect.Effect<boolean, Error>;
}

export const lerLembreteTitular = (
  fontes: FontesRecomendacao,
  contexto: ContextoAutenticado,
) =>
  fontes.lerLembreteTitular(contexto).pipe(
    Effect.mapError((causa) =>
      causa instanceof FalhaBloqueioBanco
        ? causa
        : new FalhaDependenciaRecomendacao({ etapa: "fontes", causa }),
    ),
    Effect.timeout("10 seconds"),
    Effect.catchIf(Cause.isTimeoutError, (causa) =>
      Effect.fail(new PrazoRecomendacao({ etapa: "fontes", causa })),
    ),
  );

/** A falha ou o prazo de uma fonte sobe como falha de Recomendação. */
const daFonte = <A>(leitura: Effect.Effect<A, Error>) =>
  leitura.pipe(
    Effect.mapError((causa) =>
      causa instanceof FalhaBloqueioBanco
        ? causa
        : new FalhaDependenciaRecomendacao({ etapa: "fontes", causa }),
    ),
    Effect.timeout("10 seconds"),
    Effect.catchIf(Cause.isTimeoutError, (causa) =>
      Effect.fail(new PrazoRecomendacao({ etapa: "fontes", causa })),
    ),
  );

/**
 * O registro que acompanha a leitura, gravado na mesma transação da decisão
 * (a leitura sensível de quem pediu).
 */
export type RegistroDaLeitura = (
  tx: TransacaoComContexto,
) => Effect.Effect<void, ErroBanco>;

/** Lê o que Recomendação guarda do aluno e decide sobre as fontes dadas. */
const decidir = (
  banco: BancoComContexto,
  contexto: ContextoAutenticado,
  aluno: UsuarioId,
  fonte: FonteDecisaoRecomendacao,
  registrar: RegistroDaLeitura,
) =>
  banco.executar(contexto, (tx) =>
    Effect.gen(function* () {
      yield* registrar(tx);
      const alvo = { empresaId: contexto.empresaId, usuarioId: aluno };
      const [perfil, regras, sinais] = yield* Effect.all([
        lerPerfil(tx, alvo),
        lerRegras(tx, alvo.empresaId),
        lerSinais(tx, alvo),
      ]);
      return decidirRecomendacao({
        ...fonte,
        perfil,
        regras,
        sinais,
        agora: new Date().toISOString(),
      });
    }),
  );

export const projetarRecomendacao = (
  banco: BancoComContexto,
  fontes: FontesRecomendacao,
  contexto: ContextoAutenticado,
  aluno: UsuarioId,
  registrar: RegistroDaLeitura,
) =>
  Effect.gen(function* () {
    const fonte = yield* daFonte(fontes.ler(contexto, aluno));
    const decisao = yield* decidir(banco, contexto, aluno, fonte, registrar);
    return {
      inicio: {
        obrigatorios: decisao.obrigatorios,
        recomendados: decisao.recomendados.slice(0, 3),
        continuar: fonte.continuar,
        proximoEvento: fonte.proximoEvento,
      },
      ordem: decisao.catalogo,
      proveniencias: decisao.provenienciasAtuais,
    };
  });

/**
 * A ordem do catálogo: a mesma decisão do Início, sem ler o "continuar" e o
 * próximo evento, que a decisão não usa.
 */
export const projetarOrdemCatalogo = (
  banco: BancoComContexto,
  fontes: FontesRecomendacao,
  contexto: ContextoAutenticado,
  aluno: UsuarioId,
  registrar: RegistroDaLeitura,
) =>
  Effect.gen(function* () {
    const fonte = yield* daFonte(fontes.lerDecisao(contexto, aluno));
    const decisao = yield* decidir(banco, contexto, aluno, fonte, registrar);
    return decisao.catalogo;
  });
