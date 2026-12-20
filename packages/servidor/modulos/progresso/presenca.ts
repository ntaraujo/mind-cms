import type {
  CursoId,
  CursoPublicadoProgresso,
  ContextoServicoCertificado,
  EventoDominio,
  JornadaId,
  JornadaPublicadaProgresso,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { criarConclusaoProgresso } from "./conclusao";
import { persistirAcaoAula } from "./persistir-avanco";
import { FalhaProgresso } from "./portas";

export interface DependenciasPresencaProgresso {
  readonly verificarVinculo: (
    atuacao: ContextoServicoCertificado,
  ) => Effect.Effect<boolean, FalhaProgresso>;
  readonly curso: (
    atuacao: ContextoServicoCertificado,
    cursoId: CursoId,
  ) => Effect.Effect<CursoPublicadoProgresso, FalhaProgresso>;
  readonly jornada: (
    atuacao: ContextoServicoCertificado,
    jornadaId: JornadaId,
  ) => Effect.Effect<JornadaPublicadaProgresso, FalhaProgresso>;
  readonly nome: (
    atuacao: ContextoServicoCertificado,
  ) => Effect.Effect<string, FalhaProgresso>;
  readonly limiteVideo: (
    atuacao: ContextoServicoCertificado,
  ) => Effect.Effect<number, FalhaProgresso>;
}

export const criarAplicarPresenca =
  (dependencias: DependenciasPresencaProgresso) =>
  (
    tx: TransacaoComContexto,
    evento: Extract<EventoDominio, { tipo: "presenca.registrada" }>,
  ) =>
    Effect.gen(function* () {
      const atuacao: ContextoServicoCertificado = {
        ator: {
          servico: "eventos-ao-vivo",
          recebimentoId: evento.id,
        },
        alvo: {
          empresaId: evento.empresa,
          usuarioId: evento.payload.usuarioId,
        },
      };
      const vinculo = yield* dependencias
        .verificarVinculo(atuacao)
        .pipe(Effect.timeout("5 seconds"));
      if (!vinculo) {
        return yield* new FalhaProgresso({
          tipo: "nao_encontrado",
          causa: new Error("Titular da presença sem vínculo ativo"),
        });
      }
      const curso = yield* dependencias
        .curso(atuacao, evento.payload.cursoId)
        .pipe(Effect.timeout("5 seconds"));
      const limite = yield* dependencias
        .limiteVideo(atuacao)
        .pipe(Effect.timeout("5 seconds"));
      const escopo = `progresso-presenca:${atuacao.alvo.usuarioId}`;
      yield* tx.consultas.execute(
        sql`select set_config('app.escopo', ${escopo}, true)`,
      );
      const concluir = criarConclusaoProgresso({
        nome: () => dependencias.nome(atuacao),
        jornada: (_, jornadaId) => dependencias.jornada(atuacao, jornadaId),
      });
      yield* persistirAcaoAula(
        tx,
        atuacao.alvo,
        curso,
        evento.payload.aulaId,
        { tipo: "ao_vivo" },
        limite,
        { concluir },
      );
      yield* tx.consultas.execute(
        sql`select set_config('app.escopo', ${"empresa"}, true)`,
      );
    }).pipe(
      Effect.mapError((causa) =>
        causa instanceof FalhaProgresso
          ? causa
          : new FalhaProgresso({ tipo: "interno", causa }),
      ),
    );
