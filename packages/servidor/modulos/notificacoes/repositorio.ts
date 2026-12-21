import {
  aparelhoNotificacaoIdSchema,
  eventoDominioIdSchema,
  notificacaoIdSchema,
  preferenciasNotificacaoPadrao,
  type ContextoAutenticado,
  type CursorPagina,
  type EmpresaId,
  type Notificacao,
  type PaginaEntrada,
  type UsuarioId,
} from "@mind/contrato";
import { and, desc, eq, isNull } from "drizzle-orm";
import { Clock, Data, Effect } from "effect";
import type {
  criarServicoBanco,
  TransacaoComContexto,
} from "../../src/banco/servico";
import type { RepositorioNotificacoes } from "./portas";
import {
  agendasProcessadasNotificacao,
  aparelhosNotificacao,
  encontrosConfirmadosNotificacao,
  fatosProcessadosNotificacao,
  notificacoesEnviadas,
  preferenciasNotificacao,
} from "./schema";

class RegistroNaoRetornado extends Data.TaggedError(
  "RegistroNaoRetornado",
)<{}> {}

export const doDono = (
  dono: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
) =>
  and(
    eq(notificacoesEnviadas.empresaId, dono.empresaId),
    eq(notificacoesEnviadas.usuarioId, dono.usuarioId),
  );

/** Do mais novo para o mais antigo; o id desempata o mesmo instante. */
const vemAntes = (a: CursorPagina, b: CursorPagina) =>
  a.instante !== b.instante
    ? Date.parse(a.instante) > Date.parse(b.instante)
    : a.id > b.id;

/** Uma página da caixa, continuando depois do cursor recebido. */
const paginarCaixa = (
  itens: readonly Notificacao[],
  { limite, cursor }: PaginaEntrada,
) => {
  const chave = (item: Notificacao): CursorPagina => ({
    instante: item.criadaEm,
    id: item.id,
  });
  const ordenados = [...itens].sort((a, b) =>
    vemAntes(chave(a), chave(b)) ? -1 : vemAntes(chave(b), chave(a)) ? 1 : 0,
  );
  const restantes =
    cursor === null
      ? ordenados
      : ordenados.filter((item) => vemAntes(cursor, chave(item)));
  const pagina = restantes.slice(0, limite);
  const ultimo = pagina.at(-1);
  return {
    itens: pagina,
    proximoCursor:
      restantes.length > limite && ultimo !== undefined ? chave(ultimo) : null,
  };
};

export const campos = {
  dados: notificacoesEnviadas.dados,
  lidaEm: notificacoesEnviadas.lidaEm,
  acaoConcluida: notificacoesEnviadas.acaoConcluida,
};

export const montar = (linha: {
  readonly dados: Omit<Notificacao, "lidaEm">;
  readonly lidaEm: Date | null;
  readonly acaoConcluida: boolean;
}) => ({
  ...linha.dados,
  lidaEm: linha.lidaEm === null ? null : linha.lidaEm.toISOString(),
  acaoRapida: linha.acaoConcluida ? null : linha.dados.acaoRapida,
});

const bloquearDono = (
  tx: TransacaoComContexto,
  empresaId: EmpresaId,
  usuarioId: UsuarioId,
) =>
  Effect.gen(function* () {
    const [linha] = yield* tx.consultas
      .insert(preferenciasNotificacao)
      .values({
        empresaId,
        usuarioId,
        preferencias: preferenciasNotificacaoPadrao,
      })
      .onConflictDoUpdate({
        target: [
          preferenciasNotificacao.empresaId,
          preferenciasNotificacao.usuarioId,
        ],
        set: { usuarioId },
      })
      .returning({
        preferencias: preferenciasNotificacao.preferencias,
        sequencia: preferenciasNotificacao.sequencia,
      });
    if (linha === undefined) return yield* new RegistroNaoRetornado();
    return linha;
  });

export const criarRepositorioNotificacoes = (
  banco: ReturnType<typeof criarServicoBanco>,
): RepositorioNotificacoes => {
  const executar = <A, E>(
    contexto: ContextoAutenticado,
    corpo: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
  ) =>
    Effect.scoped(
      banco.pipe(Effect.flatMap((db) => db.executar(contexto, corpo))),
    );

  return {
    registrarAgenda: (tx, evento) =>
      Effect.map(
        tx.consultas
          .insert(agendasProcessadasNotificacao)
          .values({ empresaId: evento.empresa, eventoId: evento.id })
          .onConflictDoNothing()
          .returning({ eventoId: agendasProcessadasNotificacao.eventoId }),
        (linhas) => linhas.length === 1,
      ),
    registrarFato: (tx, evento, usuarioId) =>
      Effect.map(
        tx.consultas
          .insert(fatosProcessadosNotificacao)
          .values({ empresaId: evento.empresa, usuarioId, eventoId: evento.id })
          .onConflictDoNothing()
          .returning({ eventoId: fatosProcessadosNotificacao.eventoId }),
        (linhas) => linhas.length === 1,
      ),
    registrarAparelho: (contexto, inscricao) =>
      executar(contexto, (tx) =>
        Effect.gen(function* () {
          const [linha] = yield* tx.consultas
            .insert(aparelhosNotificacao)
            .values({
              empresaId: contexto.empresaId,
              usuarioId: contexto.usuarioId,
              id: aparelhoNotificacaoIdSchema.parse(crypto.randomUUID()),
              endpoint: inscricao.endpoint,
              inscricao,
            })
            .onConflictDoUpdate({
              target: [
                aparelhosNotificacao.empresaId,
                aparelhosNotificacao.usuarioId,
                aparelhosNotificacao.endpoint,
              ],
              set: { inscricao },
            })
            .returning({ id: aparelhosNotificacao.id });
          if (linha === undefined) return yield* new RegistroNaoRetornado();
          return linha.id;
        }),
      ),
    caixa: (contexto, pagina) =>
      executar(contexto, (tx) =>
        Effect.map(
          tx.consultas
            .select(campos)
            .from(notificacoesEnviadas)
            .where(doDono(contexto))
            .orderBy(desc(notificacoesEnviadas.sequencia)),
          (linhas) => {
            const itens = linhas.map(montar);
            const [primeiro] = itens;
            return {
              ...paginarCaixa(itens, pagina),
              naoLidas: itens.filter((item) => item.lidaEm === null).length,
              cursor: primeiro === undefined ? null : primeiro.id,
            };
          },
        ),
      ),
    ler: (contexto, id) =>
      executar(contexto, (tx) =>
        Effect.map(
          tx.consultas
            .select(campos)
            .from(notificacoesEnviadas)
            .where(and(doDono(contexto), eq(notificacoesEnviadas.id, id))),
          ([linha]) =>
            linha === undefined
              ? null
              : {
                  acaoOriginal: linha.dados.acaoRapida,
                  concluida: linha.acaoConcluida,
                },
        ),
      ),
    marcarLida: (contexto, id, concluirAcao) =>
      executar(contexto, (tx) =>
        Effect.gen(function* () {
          const alvo = and(doDono(contexto), eq(notificacoesEnviadas.id, id));
          const agora = new Date(yield* Clock.currentTimeMillis);
          yield* tx.consultas
            .update(notificacoesEnviadas)
            .set({ lidaEm: agora })
            .where(and(alvo, isNull(notificacoesEnviadas.lidaEm)));
          if (concluirAcao)
            yield* tx.consultas
              .update(notificacoesEnviadas)
              .set({ acaoConcluida: true })
              .where(alvo);
          const [linha] = yield* tx.consultas
            .select(campos)
            .from(notificacoesEnviadas)
            .where(alvo);
          return linha === undefined ? null : montar(linha);
        }),
      ),
    marcarTodasLidas: (contexto) =>
      executar(contexto, (tx) =>
        Effect.gen(function* () {
          const agora = new Date(yield* Clock.currentTimeMillis);
          yield* tx.consultas
            .update(notificacoesEnviadas)
            .set({ lidaEm: agora })
            .where(and(doDono(contexto), isNull(notificacoesEnviadas.lidaEm)));
          const restantes = yield* tx.consultas
            .select({ id: notificacoesEnviadas.id })
            .from(notificacoesEnviadas)
            .where(and(doDono(contexto), isNull(notificacoesEnviadas.lidaEm)));
          return { naoLidas: restantes.length };
        }),
      ),
    preferencias: (contexto) =>
      executar(contexto, (tx) =>
        Effect.gen(function* () {
          const [linha] = yield* tx.consultas
            .select({ preferencias: preferenciasNotificacao.preferencias })
            .from(preferenciasNotificacao)
            .where(
              and(
                eq(preferenciasNotificacao.empresaId, contexto.empresaId),
                eq(preferenciasNotificacao.usuarioId, contexto.usuarioId),
              ),
            );
          return linha === undefined
            ? preferenciasNotificacaoPadrao
            : linha.preferencias;
        }),
      ),
    ajustarPreferencias: (contexto, preferencias) =>
      executar(contexto, (tx) =>
        Effect.gen(function* () {
          yield* tx.consultas
            .insert(preferenciasNotificacao)
            .values({
              empresaId: contexto.empresaId,
              usuarioId: contexto.usuarioId,
              preferencias,
            })
            .onConflictDoUpdate({
              target: [
                preferenciasNotificacao.empresaId,
                preferenciasNotificacao.usuarioId,
              ],
              set: { preferencias },
            });
          const notificacoes = yield* tx.consultas
            .select({
              id: notificacoesEnviadas.id,
              dados: notificacoesEnviadas.dados,
              planejamentoPush: notificacoesEnviadas.planejamentoPush,
            })
            .from(notificacoesEnviadas)
            .where(doDono(contexto))
            .orderBy(notificacoesEnviadas.id)
            .for("update");
          for (const notificacao of notificacoes) {
            if (preferencias[notificacao.dados.tipo]) continue;
            if (
              !notificacao.planejamentoPush.some(
                (entrega) => entrega.estado === "pendente",
              )
            )
              continue;
            yield* tx.consultas
              .update(notificacoesEnviadas)
              .set({
                planejamentoPush: notificacao.planejamentoPush.map((entrega) =>
                  entrega.estado === "pendente"
                    ? {
                        aparelhoId: entrega.aparelhoId,
                        estado: "cancelado" as const,
                        motivo: "preferencia" as const,
                      }
                    : entrega,
                ),
              })
              .where(
                and(
                  doDono(contexto),
                  eq(notificacoesEnviadas.id, notificacao.id),
                ),
              );
          }
          return preferencias;
        }),
      ),
    aceita: (tx, empresaId, usuarioId, tipo) =>
      Effect.gen(function* () {
        const linha = yield* bloquearDono(tx, empresaId, usuarioId);
        return linha.preferencias[tipo];
      }),
    inscrito: (tx, empresaId, usuarioId, eventoId) =>
      Effect.map(
        tx.consultas
          .select({ eventoId: encontrosConfirmadosNotificacao.eventoId })
          .from(encontrosConfirmadosNotificacao)
          .where(
            and(
              eq(encontrosConfirmadosNotificacao.empresaId, empresaId),
              eq(encontrosConfirmadosNotificacao.usuarioId, usuarioId),
              eq(encontrosConfirmadosNotificacao.eventoId, eventoId),
            ),
          ),
        (linhas) => linhas.length > 0,
      ),
    confirmarInscricao: (tx, empresaId, usuarioId, eventoId) =>
      Effect.gen(function* () {
        yield* bloquearDono(tx, empresaId, usuarioId);
        yield* tx.consultas
          .insert(encontrosConfirmadosNotificacao)
          .values({ empresaId, usuarioId, eventoId })
          .onConflictDoNothing();
        yield* tx.consultas
          .update(notificacoesEnviadas)
          .set({ acaoConcluida: true })
          .where(
            and(
              doDono({ empresaId, usuarioId }),
              eq(notificacoesEnviadas.encontro, eventoId),
            ),
          );
      }),
    criar: (tx, evento, usuarioId, dados) =>
      Effect.gen(function* () {
        const empresaId = evento.empresa;
        const preferencia = yield* bloquearDono(tx, empresaId, usuarioId);
        if (!preferencia.preferencias[dados.tipo]) return;
        const [existente] = yield* tx.consultas
          .select({ id: notificacoesEnviadas.id })
          .from(notificacoesEnviadas)
          .where(
            and(
              doDono({ empresaId, usuarioId }),
              eq(notificacoesEnviadas.origem, evento.id),
            ),
          );
        if (existente !== undefined) return;
        const sequencia = preferencia.sequencia + 1n;
        yield* tx.consultas
          .update(preferenciasNotificacao)
          .set({ sequencia })
          .where(
            and(
              eq(preferenciasNotificacao.empresaId, empresaId),
              eq(preferenciasNotificacao.usuarioId, usuarioId),
            ),
          );
        const id = notificacaoIdSchema.parse(crypto.randomUUID());
        const agora = yield* Clock.currentTimeMillis;
        const aparelhos = yield* tx.consultas
          .select({
            aparelhoId: aparelhosNotificacao.id,
            inscricao: aparelhosNotificacao.inscricao,
          })
          .from(aparelhosNotificacao)
          .where(
            and(
              eq(aparelhosNotificacao.empresaId, empresaId),
              eq(aparelhosNotificacao.usuarioId, usuarioId),
            ),
          );
        const planejamentoPush = aparelhos
          .filter(
            ({ inscricao }) =>
              inscricao.expirationTime === null ||
              inscricao.expirationTime > agora,
          )
          .map(({ aparelhoId }) => ({
            aparelhoId,
            estado: "pendente" as const,
          }));
        const encontro =
          dados.destino.tipo === "evento" ? dados.destino.eventoId : null;
        const linhas = yield* tx.consultas
          .insert(notificacoesEnviadas)
          .values({
            empresaId,
            usuarioId,
            id,
            sequencia,
            origem: evento.id,
            encontro,
            dados: { ...dados, id, criadaEm: evento.ocorridoEm },
            planejamentoPush,
          })
          .onConflictDoNothing({
            target: [
              notificacoesEnviadas.empresaId,
              notificacoesEnviadas.usuarioId,
              notificacoesEnviadas.origem,
            ],
          })
          .returning({ id: notificacoesEnviadas.id });
        if (linhas.length === 0) return;
        yield* tx.registrarEvento({
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          versao: 1,
          empresa: empresaId,
          ocorridoEm: new Date(agora).toISOString(),
          tipo: "notificacao.enviada",
          payload: { notificacaoId: id, usuarioId, tipo: dados.tipo },
        });
      }),
  };
};
