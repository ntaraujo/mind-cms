import type {
  ContextoAutenticado,
  InicioAluno,
  UsuarioId,
} from "@mind/contrato";
import { Cause, Effect } from "effect";

import {
  FalhaBloqueioBanco,
  type BancoComContexto,
} from "../../src/banco/servico";
import {
  decidirRecomendacao,
  type CursoRecomendacao,
  type DadosRecomendacao,
} from "@mind/contrato";
import { FalhaDependenciaRecomendacao, PrazoRecomendacao } from "./erros";
import { lerPerfil, lerRegras, lerSinais } from "./repositorio";

export interface FontesRecomendacao {
  readonly ler: (
    ator: ContextoAutenticado,
    usuarioId: UsuarioId,
  ) => Effect.Effect<
    {
      readonly cursos: readonly CursoRecomendacao[];
      readonly obrigatorios: DadosRecomendacao["obrigatorios"];
      readonly prioridades: DadosRecomendacao["prioridades"];
      readonly iniciados: ReadonlySet<CursoRecomendacao["cursoId"]>;
      readonly concluidos: ReadonlySet<CursoRecomendacao["cursoId"]>;
      readonly continuar: InicioAluno["continuar"];
      readonly proximoEvento: InicioAluno["proximoEvento"];
    },
    Error
  >;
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

export const projetarRecomendacao = (
  banco: BancoComContexto,
  fontes: FontesRecomendacao,
  contexto: ContextoAutenticado,
  aluno: UsuarioId,
) =>
  Effect.gen(function* () {
    const fonte = yield* fontes.ler(contexto, aluno).pipe(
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
    return yield* banco.executar(contexto, (tx) =>
      Effect.gen(function* () {
        const alvo = { empresaId: contexto.empresaId, usuarioId: aluno };
        const [perfil, regras, sinais] = yield* Effect.all([
          lerPerfil(tx, alvo),
          lerRegras(tx, alvo.empresaId),
          lerSinais(tx, alvo),
        ]);
        const decisao = decidirRecomendacao({
          ...fonte,
          perfil,
          regras,
          sinais,
          agora: new Date().toISOString(),
        });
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
      }),
    );
  });
