import type {
  AgendamentoDuravel,
  DespertarCoordenacao,
  EventoDominio,
  ReferenciaCoordenacao,
} from "@mind/contrato";
import { and, eq, isNull } from "drizzle-orm";
import { usuarioIdSchema } from "@mind/contrato";
import { Data, Effect } from "effect";
import { coordenacoes, obrigacoesEvento } from "../banco/schema";
import type { TransacaoComContexto } from "../banco/servico";
import type { FatoParaPublicacao } from "../eventos/publicador";
import { obrigacoesDoEvento } from "../eventos/obrigacoes";

export class FalhaCoordenacao extends Data.TaggedError("FalhaCoordenacao")<{
  readonly causa: unknown;
}> {}

export type Despertador = (
  registro: AgendamentoDuravel<DespertarCoordenacao>,
) => Effect.Effect<void, FalhaCoordenacao>;

export interface AgendaCoordenacao {
  getByName(nome: string): {
    agendar(registro: AgendamentoDuravel<DespertarCoordenacao>): Promise<void>;
  };
}

export const criarDespertador =
  (agenda: AgendaCoordenacao): Despertador =>
  (registro) => {
    const { acao } = registro;
    const referencia =
      acao.tipo === "publicar" ? acao.referencias[0] : acao.referencia;
    if (referencia === undefined)
      return Effect.fail(
        new FalhaCoordenacao({ causa: new Error("Despertar sem referência") }),
      );
    return Effect.tryPromise({
      try: () =>
        agenda
          .getByName(`coordenacao:${acao.tipo}:${referencia.geracao}`)
          .agendar(registro),
      catch: (causa) => new FalhaCoordenacao({ causa }),
    }).pipe(
      Effect.timeout("5 seconds"),
      Effect.catchTag("TimeoutError", (causa) =>
        Effect.fail(new FalhaCoordenacao({ causa })),
      ),
    );
  };

export const impedirCoordenacaoCarga: Despertador = () =>
  Effect.fail(
    new FalhaCoordenacao({
      causa: new Error("Agendamento proibido na carga direta"),
    }),
  );

export const obrigacoesDaSaida = (evento: EventoDominio) =>
  obrigacoesDoEvento(evento).map(
    (consumidor) =>
      ({
        eventoId: evento.id,
        empresaId: evento.empresa,
        tipo: evento.tipo,
        consumidor,
        estado: "pendente",
      }) satisfies typeof obrigacoesEvento.$inferInsert,
  );

export const coordenarPublicacao = (fatos: readonly FatoParaPublicacao[]) => {
  const executarEm = new Date(Date.now() + 20_000).toISOString();
  const registros = fatos.map(
    (fato) =>
      ({
        geracao: fato.tentativaPublicacaoId,
        tipo: fato.evento.tipo,
        empresaId: fato.evento.empresa,
        eventoId: fato.evento.id,
        executarEm,
        limiteEm: new Date(Date.parse(executarEm) + 55_000).toISOString(),
        estado: "armada",
      }) satisfies typeof coordenacoes.$inferInsert,
  );
  const referencias = registros.map(({ geracao, tipo, empresaId }) => ({
    geracao,
    tipo,
    empresaId,
  }));
  const alarme = {
    executarEm,
    acao: { tipo: "publicar", referencias },
  } satisfies AgendamentoDuravel<DespertarCoordenacao>;
  return { registros, alarme };
};

export const contextoCoordenacao = ({ empresaId }: ReferenciaCoordenacao) =>
  empresaId === null
    ? {
        escopo: "configuracao-global" as const,
        usuarioId: usuarioIdSchema.parse("sistema"),
      }
    : { empresaId, usuarioId: null };

export const confirmarCoordenacao = (
  tx: TransacaoComContexto,
  ref: ReferenciaCoordenacao,
  executarEm: string,
) =>
  Effect.gen(function* () {
    const chave = and(
      eq(coordenacoes.geracao, ref.geracao),
      eq(coordenacoes.tipo, ref.tipo),
      ref.empresaId === null
        ? isNull(coordenacoes.empresaId)
        : eq(coordenacoes.empresaId, ref.empresaId),
    );
    const [sonda] = yield* tx.consultas
      .insert(coordenacoes)
      .values({ ...ref, executarEm, limiteEm: executarEm, estado: "cancelada" })
      .onConflictDoNothing()
      .returning({ geracao: coordenacoes.geracao });
    if (sonda !== undefined) {
      yield* tx.consultas.delete(coordenacoes).where(chave);
      return null;
    }
    const leitura = tx.consultas.select().from(coordenacoes).where(chave);
    const [registro] = yield* ref.tipo === "tutor.expirar" ||
    ref.tipo === "privacidade.expurgar_marcador"
      ? leitura.for("update")
      : leitura;
    if (registro === undefined)
      return yield* new FalhaCoordenacao({
        causa: new Error("Escopo da coordenação divergente"),
      });
    if (registro.estado === "prazo" && registro.eventoId !== null) {
      const [recuperacao] = yield* tx.consultas
        .select()
        .from(coordenacoes)
        .where(
          and(
            eq(coordenacoes.geracao, `${ref.geracao}:recuperacao`),
            eq(coordenacoes.estado, "armada"),
            eq(coordenacoes.eventoId, registro.eventoId),
          ),
        );
      return recuperacao === undefined ? null : recuperacao;
    }
    return registro.estado === "armada" ? registro : null;
  });
