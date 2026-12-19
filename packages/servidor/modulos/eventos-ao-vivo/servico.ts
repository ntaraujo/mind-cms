import {
  codigoQrSchema,
  eventoAoVivoIdSchema,
  eventoDominioIdSchema,
  sessaoIdSchema,
  type AnexarGravacao,
  type CodigoQr,
  type ContextoAutenticado,
  type ContextoChaveApi,
  type CriarEventoAoVivo,
  type CriarSessaoAoVivo,
  type EmpresaId,
  type EventoAoVivoId,
  type EventoDominio,
  type QrSala,
  type SessaoId,
  type UsuarioId,
  type WebhookVideo,
} from "@mind/contrato";
import { Clock, Data, Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import {
  mostrarPresenca,
  mostrarSessao,
  repositorioAoVivo,
  resumo,
} from "./repositorio";
import type { presencasAoVivo, sessoesAoVivo } from "./schema";

export class AoVivoSemPermissao extends Data.TaggedError("AoVivoSemPermissao")<{
  readonly operacao: string;
}> {}
export class AoVivoConflito extends Data.TaggedError("AoVivoConflito")<{
  readonly motivo: "sem_sala" | "sem_link" | "fora_da_janela" | "qr_invalido";
}> {}
export class AoVivoFalhaCoordenacao extends Data.TaggedError(
  "AoVivoFalhaCoordenacao",
)<{
  readonly cause: unknown;
}> {}
export class AoVivoPrazo extends Data.TaggedError("AoVivoPrazo")<{
  readonly operacao: string;
}> {}

export interface JanelaQr {
  readonly empresaId: EmpresaId;
  readonly sessaoId: SessaoId;
  readonly inicioMs: number;
  readonly fimMs: number;
}
export interface CoordenadorQrSala {
  readonly emitir: (
    janela: JanelaQr,
  ) => Effect.Effect<QrSala, AoVivoConflito | AoVivoFalhaCoordenacao>;
  readonly aceitar: (
    janela: JanelaQr,
    usuarioId: UsuarioId,
    codigo: CodigoQr,
  ) => Effect.Effect<number, AoVivoConflito | AoVivoFalhaCoordenacao>;
}
export const escopoPresencaVideo = "eventos:presenca";

type Repo = ReturnType<typeof repositorioAoVivo>;
type Sessao = typeof sessoesAoVivo.$inferSelect;
type DadosPresenca = Pick<
  typeof presencasAoVivo.$inferSelect,
  "usuarioId" | "origem" | "registradaEm" | "duracaoSegundos"
>;
type Fato = Extract<
  EventoDominio,
  {
    tipo:
      | "evento.agendado"
      | "inscricao.confirmada"
      | "presenca.registrada"
      | "gravacao.anexada";
  }
>;
type FatoNovo = Fato extends infer T
  ? T extends Fato
    ? Pick<T, "tipo" | "payload">
    : never
  : never;
const agora = Clock.currentTimeMillis.pipe(Effect.map((ms) => new Date(ms)));

const publicar = (repo: Repo, empresa: EmpresaId, em: Date, fato: FatoNovo) =>
  repo.registrarEvento({
    ...fato,
    id: eventoDominioIdSchema.parse(crypto.randomUUID()),
    empresa,
    versao: 1,
    ocorridoEm: em.toISOString(),
  });

const registrarPresenca = (repo: Repo, sessao: Sessao, dados: DadosPresenca) =>
  Effect.gen(function* () {
    const {
      empresaId,
      eventoId,
      jornadaId,
      cursoId,
      aulaId,
      id: sessaoId,
    } = sessao;
    const { usuarioId, registradaEm, duracaoSegundos } = dados;
    const [inserida] = yield* repo.inserirPresenca({
      empresaId,
      sessaoId,
      ...dados,
    });
    if (inserida !== undefined) {
      yield* publicar(repo, empresaId, registradaEm, {
        tipo: "presenca.registrada",
        payload: { eventoId, jornadaId, cursoId, aulaId, usuarioId },
      });
      return mostrarPresenca(inserida);
    }
    if (duracaoSegundos !== undefined && duracaoSegundos !== null) {
      const [atualizada] = yield* repo.complementarDuracao(
        sessaoId,
        usuarioId,
        duracaoSegundos,
      );
      if (atualizada !== undefined) return mostrarPresenca(atualizada);
    }
    return mostrarPresenca(yield* repo.presenca(sessaoId, usuarioId));
  });

const abrirJanelaQr = ({ empresaId, id, inicio, fim, sala }: Sessao) =>
  sala === null
    ? Effect.fail(new AoVivoConflito({ motivo: "sem_sala" }))
    : Effect.succeed({
        empresaId,
        sessaoId: id,
        inicioMs: inicio.getTime(),
        fimMs: fim.getTime(),
      } satisfies JanelaQr);

const prazoQr = <A, E>(effect: Effect.Effect<A, E>) =>
  effect.pipe(
    Effect.timeoutOrElse({
      duration: "5 seconds",
      orElse: () => Effect.fail(new AoVivoPrazo({ operacao: "qr_sala" })),
    }),
  );

export const criarServicoAoVivo = (
  banco: BancoComContexto,
  qr: CoordenadorQrSala,
) => {
  const em = <A, E>(
    c: ContextoAutenticado,
    operacao: string,
    papel: "plataforma" | "aluno" | "leitura",
    corpo: (repo: Repo) => Effect.Effect<A, E>,
  ) =>
    Effect.gen(function* () {
      if (
        papel === "leitura" ? c.papeis.length === 0 : !c.papeis.includes(papel)
      ) {
        return yield* new AoVivoSemPermissao({ operacao });
      }
      return yield* banco.executar(c, (tx) => corpo(repositorioAoVivo(tx, c)));
    });

  return {
    agenda: (c: ContextoAutenticado) =>
      em(c, "agenda", "leitura", (repo) =>
        repo.agenda().pipe(Effect.map((eventos) => eventos.map(resumo))),
      ),
    detalhe: (c: ContextoAutenticado, id: EventoAoVivoId) =>
      em(c, "detalhe", "leitura", (repo) =>
        Effect.gen(function* () {
          const evento = yield* repo.evento(id);
          const sessoes = yield* repo.sessoes(id);
          return { ...resumo(evento), sessoes: sessoes.map(mostrarSessao) };
        }),
      ),
    criarEvento: (c: ContextoAutenticado, dados: CriarEventoAoVivo) =>
      em(c, "criarEvento", "plataforma", (repo) =>
        Effect.gen(function* () {
          const evento = {
            ...dados,
            empresaId: c.empresaId,
            id: eventoAoVivoIdSchema.parse(crypto.randomUUID()),
            inicio: new Date(dados.inicio),
          };
          yield* repo.inserirEvento(evento);
          const saida = resumo(evento);
          yield* publicar(repo, c.empresaId, yield* agora, {
            tipo: "evento.agendado",
            payload: saida,
          });
          return saida;
        }),
      ),
    criarSessao: (c: ContextoAutenticado, dados: CriarSessaoAoVivo) =>
      em(c, "criarSessao", "plataforma", (repo) =>
        Effect.gen(function* () {
          yield* repo.evento(dados.eventoId);
          const sessao = {
            ...dados,
            empresaId: c.empresaId,
            id: sessaoIdSchema.parse(crypto.randomUUID()),
            inicio: new Date(dados.inicio),
            fim: new Date(dados.fim),
            gravacaoId: null,
          };
          yield* repo.inserirSessao(sessao);
          return mostrarSessao(sessao);
        }),
      ),
    inscrever: (c: ContextoAutenticado, eventoId: EventoAoVivoId) =>
      em(c, "inscrever", "aluno", (repo) =>
        Effect.gen(function* () {
          const { jornadaId } = yield* repo.evento(eventoId);
          const confirmadoEm = yield* agora;
          const { empresaId, usuarioId } = c;
          const inscricao = { empresaId, eventoId, usuarioId, confirmadoEm };
          const [inserida] = yield* repo.inscrever(inscricao);
          if (inserida === undefined)
            return yield* repo.ingresso({ eventoId, usuarioId });
          const codigoQr = codigoQrSchema.parse(crypto.randomUUID());
          yield* repo.emitirIngresso({
            empresaId,
            eventoId,
            usuarioId,
            codigoQr,
          });
          yield* publicar(repo, empresaId, confirmadoEm, {
            tipo: "inscricao.confirmada",
            payload: { eventoId, jornadaId, usuarioId },
          });
          return {
            eventoId,
            codigoQr,
            confirmadoEm: confirmadoEm.toISOString(),
            credenciadoEm: null,
          };
        }),
      ),
    ingresso: (c: ContextoAutenticado, eventoId: EventoAoVivoId) =>
      em(c, "ingresso", "aluno", (repo) =>
        repo.ingresso({ eventoId, usuarioId: c.usuarioId }),
      ),
    credenciar: (
      c: ContextoAutenticado,
      eventoId: EventoAoVivoId,
      codigoQr: CodigoQr,
    ) =>
      em(c, "credenciar", "plataforma", (repo) =>
        agora.pipe(
          Effect.flatMap((em) => repo.credenciar(eventoId, codigoQr, em)),
        ),
      ),
    qrSala: (c: ContextoAutenticado, id: SessaoId) =>
      em(c, "qrSala", "plataforma", (repo) =>
        repo.sessao(id).pipe(
          Effect.flatMap(abrirJanelaQr),
          Effect.flatMap((janela) => prazoQr(qr.emitir(janela))),
        ),
      ),
    registrarPresencaQr: (
      c: ContextoAutenticado,
      id: SessaoId,
      codigoQr: CodigoQr,
    ) =>
      em(c, "registrarPresencaQr", "aluno", (repo) =>
        Effect.gen(function* () {
          const sessao = yield* repo.sessao(id);
          const janela = yield* abrirJanelaQr(sessao);
          const registradaMs = yield* prazoQr(
            qr.aceitar(janela, c.usuarioId, codigoQr),
          );
          return yield* registrarPresenca(repo, sessao, {
            usuarioId: c.usuarioId,
            origem: "qr_sala",
            registradaEm: new Date(registradaMs),
            duracaoSegundos: null,
          });
        }),
      ),
    abrirLink: (c: ContextoAutenticado, id: SessaoId) =>
      em(c, "abrirLink", "aluno", (repo) =>
        Effect.gen(function* () {
          const sessao = yield* repo.sessao(id);
          const { link } = sessao;
          if (link === null)
            return yield* new AoVivoConflito({ motivo: "sem_link" });
          const presenca = yield* registrarPresenca(repo, sessao, {
            usuarioId: c.usuarioId,
            origem: "link",
            registradaEm: yield* agora,
            duracaoSegundos: null,
          });
          return { link, presenca };
        }),
      ),
    webhookVideo: (c: ContextoChaveApi, dados: WebhookVideo) =>
      Effect.gen(function* () {
        if (!c.escopos.includes(escopoPresencaVideo)) {
          return yield* new AoVivoSemPermissao({ operacao: "webhookVideo" });
        }
        const contexto = { empresaId: c.empresaId, usuarioId: dados.usuarioId };
        return yield* banco.executar(contexto, (tx) =>
          Effect.gen(function* () {
            const repo = repositorioAoVivo(tx, contexto);
            const sessao = yield* repo.sessao(dados.sessaoId);
            if (sessao.link === null)
              return yield* new AoVivoConflito({ motivo: "sem_link" });
            return yield* registrarPresenca(repo, sessao, {
              usuarioId: dados.usuarioId,
              origem: "webhook",
              registradaEm: new Date(dados.entradaEm),
              duracaoSegundos: dados.duracaoSegundos,
            });
          }),
        );
      }),
    anexarGravacao: (
      c: ContextoAutenticado,
      { sessaoId, arquivoId }: AnexarGravacao,
    ) =>
      em(c, "anexarGravacao", "plataforma", (repo) =>
        Effect.gen(function* () {
          const [atualizada] = yield* repo.anexar(sessaoId, arquivoId);
          if (atualizada === undefined)
            return mostrarSessao(yield* repo.sessao(sessaoId));
          const { eventoId, jornadaId, cursoId, aulaId, titulo } = atualizada;
          yield* publicar(repo, c.empresaId, yield* agora, {
            tipo: "gravacao.anexada",
            payload: {
              sessaoId,
              eventoId,
              jornadaId,
              cursoId,
              aulaId,
              titulo,
              arquivoId,
            },
          });
          return mostrarSessao(atualizada);
        }),
      ),
  };
};
