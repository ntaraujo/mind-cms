import {
  codigoQrSchema,
  escopoPresencaVideo,
  eventoEncerrado,
  eventoNoPacote,
  linkEmHorario,
  sessaoNoPacote,
  eventoAoVivoIdSchema,
  eventoDominioIdSchema,
  sessaoIdSchema,
  type AnexarGravacao,
  type VerificarGravacao,
  type CodigoQr,
  type ContextoAutenticado,
  type PaginaEntrada,
  type ContextoChaveApi,
  type CriarEventoAoVivo,
  type CriarSessaoAoVivo,
  type EmpresaId,
  type EventoAoVivoId,
  type EventoDominio,
  type QrSala,
  type PacoteContratado,
  type SessaoId,
  type UsuarioId,
  type WebhookVideo,
} from "@mind/contrato";
import { Clock, Data, Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import { iniciarPresenca } from "./presenca";
import {
  AoVivoNaoEncontrado,
  mostrarPresenca,
  mostrarSessao,
  repositorioAoVivo,
  resumo,
} from "./repositorio";
import type { eventosAoVivo, presencasAoVivo, sessoesAoVivo } from "./schema";

export class AoVivoSemPermissao extends Data.TaggedError("AoVivoSemPermissao")<{
  readonly operacao: string;
}> {}
export class AoVivoConflito extends Data.TaggedError("AoVivoConflito")<{
  readonly motivo:
    | "sem_sala"
    | "sem_link"
    | "fora_da_janela"
    | "qr_invalido"
    | "evento_encerrado";
}> {}
export class AoVivoFalhaCoordenacao extends Data.TaggedError(
  "AoVivoFalhaCoordenacao",
)<{
  readonly cause: Error;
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

type Repo = ReturnType<typeof repositorioAoVivo>;
type Evento = typeof eventosAoVivo.$inferSelect;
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
    const estado = iniciarPresenca();
    const [inserida] = yield* repo.inserirPresenca({
      empresaId,
      sessaoId,
      ...dados,
    });
    if (inserida !== undefined) {
      const publicacao = yield* estado.inserida();
      yield* publicar(repo, empresaId, registradaEm, {
        tipo: "presenca.registrada",
        payload: { eventoId, jornadaId, cursoId, aulaId, usuarioId },
      });
      yield* publicacao.publicada();
      return mostrarPresenca(inserida);
    }
    if (duracaoSegundos !== undefined && duracaoSegundos !== null) {
      const complemento = yield* estado.existenteComDuracao();
      const [atualizada] = yield* repo.complementarDuracao(
        sessaoId,
        usuarioId,
        duracaoSegundos,
      );
      if (atualizada !== undefined) {
        yield* complemento.complementada();
        return mostrarPresenca(atualizada);
      }
      const consulta = yield* complemento.inalterada();
      const presenca = yield* repo.presenca(sessaoId, usuarioId);
      yield* consulta.consultada();
      return mostrarPresenca(presenca);
    }
    const consulta = yield* estado.existente();
    const presenca = yield* repo.presenca(sessaoId, usuarioId);
    yield* consulta.consultada();
    return mostrarPresenca(presenca);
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

export type ResolverPacoteAoVivo = (
  contexto: ContextoAutenticado,
) => Effect.Effect<PacoteContratado, Error>;

export type ResolverEmpresaAoVivo = (
  empresaId: EmpresaId,
) => Effect.Effect<boolean, Error>;

type PapelAoVivo = "plataforma" | "admin" | "aluno" | "leitura";
type Visibilidade =
  | { readonly tipo: "plataforma" }
  | {
      readonly tipo: "pacote";
      readonly pacote: PacoteContratado;
    };
const autorizar = (
  c: ContextoAutenticado,
  operacao: string,
  papel: PapelAoVivo,
) =>
  (papel === "leitura" ? c.papeis.length === 0 : !c.papeis.includes(papel))
    ? Effect.fail(new AoVivoSemPermissao({ operacao }))
    : Effect.void;

/**
 * O que quem lê vê de um evento: a plataforma, tudo; o pacote, só o evento que
 * contratou e as sessões dele; `null` quando o evento não é do pacote.
 */
const recorteVisivel = (
  evento: Evento,
  sessoes: readonly Sessao[],
  visibilidade: Visibilidade,
) => {
  if (visibilidade.tipo === "plataforma") return { evento, sessoes };
  const { pacote } = visibilidade;
  if (!eventoNoPacote(pacote, evento, sessoes)) return null;
  return {
    evento,
    sessoes: sessoes.filter((sessao) => sessaoNoPacote(pacote, sessao)),
  };
};

const detalheVisivel = (
  repo: Repo,
  id: EventoAoVivoId,
  visibilidade: Visibilidade,
) =>
  Effect.gen(function* () {
    const evento = yield* repo.evento(id);
    const sessoes = yield* repo.sessoes(id);
    const recorte = recorteVisivel(evento, sessoes, visibilidade);
    if (recorte === null) {
      return yield* new AoVivoNaoEncontrado({ recurso: "evento" });
    }
    return recorte;
  });

const mostrarDetalhe = ({
  evento,
  sessoes,
}: {
  readonly evento: Evento;
  readonly sessoes: readonly Sessao[];
}) => ({ ...resumo(evento), sessoes: sessoes.map(mostrarSessao) });

const sessaoVisivel = (repo: Repo, id: SessaoId, visibilidade: Visibilidade) =>
  Effect.gen(function* () {
    const sessao = yield* repo.sessao(id);
    if (
      visibilidade.tipo === "pacote" &&
      !sessaoNoPacote(visibilidade.pacote, sessao)
    ) {
      return yield* new AoVivoNaoEncontrado({ recurso: "sessao" });
    }
    return sessao;
  });

export type VerificarGravacaoAoVivo = (
  entrada: VerificarGravacao,
) => Effect.Effect<null, Error>;

export const criarServicoAoVivo = (
  banco: BancoComContexto,
  qr: CoordenadorQrSala,
  resolverPacote: ResolverPacoteAoVivo,
  resolverEmpresa: ResolverEmpresaAoVivo,
  verificarGravacao: VerificarGravacaoAoVivo,
) => {
  const em = <A, E>(
    c: ContextoAutenticado,
    operacao: string,
    papel: PapelAoVivo,
    corpo: (repo: Repo) => Effect.Effect<A, E>,
  ) =>
    autorizar(c, operacao, papel).pipe(
      Effect.andThen(
        banco.executar(c, (tx) => corpo(repositorioAoVivo(tx, c))),
      ),
    );

  // A sessão é a autoridade; o alvo validado só muda o recorte da transação.
  const operarNoAlvo = <A, E>(
    ator: ContextoAutenticado,
    empresaId: EmpresaId,
    corpo: (repo: Repo) => Effect.Effect<A, E>,
  ) => {
    const escopo = { empresaId, usuarioId: ator.usuarioId };
    return banco.executar(escopo, (tx) => corpo(repositorioAoVivo(tx, escopo)));
  };

  const emEmpresaPlataforma = <A, E>(
    ator: ContextoAutenticado,
    operacao: string,
    empresaId: EmpresaId,
    corpo: (repo: Repo) => Effect.Effect<A, E>,
  ) =>
    Effect.gen(function* () {
      yield* autorizar(ator, operacao, "plataforma");
      if (!(yield* resolverEmpresa(empresaId))) {
        return yield* new AoVivoNaoEncontrado({ recurso: "empresa" });
      }
      return yield* operarNoAlvo(ator, empresaId, corpo);
    });

  const emVisibilidade = <A, E>(
    c: ContextoAutenticado,
    operacao: string,
    papel: "leitura" | "aluno",
    corpo: (repo: Repo, visibilidade: Visibilidade) => Effect.Effect<A, E>,
  ) =>
    Effect.gen(function* () {
      yield* autorizar(c, operacao, papel);
      const visibilidade: Visibilidade =
        papel === "leitura" && c.papeis.includes("plataforma")
          ? { tipo: "plataforma" }
          : {
              tipo: "pacote",
              pacote: yield* operacao === "inscrever"
                ? resolverPacote(c).pipe(
                    Effect.timeoutOrElse({
                      duration: "5 seconds",
                      orElse: () =>
                        Effect.fail(
                          new AoVivoPrazo({ operacao: "pacote_inscricao" }),
                        ),
                    }),
                  )
                : resolverPacote(c),
            };
      return yield* banco.executar(c, (tx) =>
        corpo(repositorioAoVivo(tx, c), visibilidade),
      );
    });

  const lerDetalhe = (
    repo: Repo,
    id: EventoAoVivoId,
    visibilidade: Visibilidade,
  ) => detalheVisivel(repo, id, visibilidade).pipe(Effect.map(mostrarDetalhe));

  /** Só os encontros do pacote de quem lê; a plataforma vê todos. */
  const visiveis = (
    repo: Repo,
    visibilidade: Visibilidade,
    eventos: readonly (typeof eventosAoVivo.$inferSelect)[],
  ) =>
    Effect.gen(function* () {
      if (visibilidade.tipo === "plataforma") return eventos.map(resumo);
      if (eventos.length === 0) return [];
      const referencias = yield* repo.referenciasDe(
        eventos.map((evento) => evento.id),
      );
      const porEvento = new Map<
        EventoAoVivoId,
        (typeof referencias)[number][]
      >();
      for (const referencia of referencias) {
        const anteriores = porEvento.get(referencia.eventoId);
        if (anteriores === undefined)
          porEvento.set(referencia.eventoId, [referencia]);
        else anteriores.push(referencia);
      }
      const { pacote } = visibilidade;
      return eventos
        .filter((evento) => {
          const sessoes = porEvento.get(evento.id);
          return sessoes === undefined
            ? pacote.jornadas.includes(evento.jornadaId)
            : eventoNoPacote(pacote, evento, sessoes);
        })
        .map(resumo);
    });

  return {
    agenda: (c: ContextoAutenticado, empresaAlvo: EmpresaId | null) =>
      Effect.gen(function* () {
        const momento = yield* agora;
        return yield* empresaAlvo !== null
          ? emEmpresaPlataforma(c, "agenda", empresaAlvo, (repo) =>
              repo
                .naoEncerrados(momento)
                .pipe(Effect.map((eventos) => eventos.map(resumo))),
            )
          : emVisibilidade(c, "agenda", "leitura", (repo, visibilidade) =>
              repo
                .naoEncerrados(momento)
                .pipe(
                  Effect.flatMap((eventos) =>
                    visiveis(repo, visibilidade, eventos),
                  ),
                ),
            );
      }),
    /**
     * A agenda de `agenda({})` com o detalhe de cada encontro, no recorte que
     * `detalhe({eventoId})` daria a quem lê, numa transação só.
     */
    agendaDetalhada: (c: ContextoAutenticado) =>
      Effect.gen(function* () {
        const momento = yield* agora;
        return yield* emVisibilidade(
          c,
          "agendaDetalhada",
          "leitura",
          (repo, visibilidade) =>
            Effect.gen(function* () {
              const eventos = yield* repo.naoEncerrados(momento);
              if (eventos.length === 0) return [];
              const sessoes = yield* repo.sessoesDe(
                eventos.map((evento) => evento.id),
              );
              return eventos.flatMap((evento) => {
                const recorte = recorteVisivel(
                  evento,
                  sessoes.filter(({ eventoId }) => eventoId === evento.id),
                  visibilidade,
                );
                return recorte === null ? [] : [mostrarDetalhe(recorte)];
              });
            }),
        );
      }),
    /**
     * Uma página dos encontros encerrados. O pacote filtra depois de ler, então
     * uma página pode vir com menos itens que o limite; o cursor segue a
     * última linha lida, e a próxima página continua dali.
     */
    encerrados: (c: ContextoAutenticado, { limite, cursor }: PaginaEntrada) =>
      Effect.gen(function* () {
        const momento = yield* agora;
        return yield* emVisibilidade(
          c,
          "encerrados",
          "leitura",
          (repo, visibilidade) =>
            Effect.gen(function* () {
              const linhas = yield* repo.encerrados(
                momento,
                cursor,
                limite + 1,
              );
              const lidas = linhas.slice(0, limite);
              const ultima = lidas.at(-1);
              return {
                itens: yield* visiveis(repo, visibilidade, lidas),
                proximoCursor:
                  linhas.length > limite && ultima !== undefined
                    ? { instante: ultima.inicio.toISOString(), id: ultima.id }
                    : null,
              };
            }),
        );
      }),
    daEmpresa: (c: ContextoAutenticado) =>
      em(c, "daEmpresa", "admin", (repo) =>
        repo.agenda().pipe(Effect.map((eventos) => eventos.map(resumo))),
      ),
    detalhe: (
      c: ContextoAutenticado,
      id: EventoAoVivoId,
      empresaAlvo: EmpresaId | null,
    ) =>
      empresaAlvo === null
        ? emVisibilidade(c, "detalhe", "leitura", (repo, visibilidade) =>
            lerDetalhe(repo, id, visibilidade),
          )
        : emEmpresaPlataforma(c, "detalhe", empresaAlvo, (repo) =>
            lerDetalhe(repo, id, { tipo: "plataforma" }),
          ),
    criarEvento: (c: ContextoAutenticado, dados: CriarEventoAoVivo) =>
      emEmpresaPlataforma(c, "criarEvento", dados.empresaId, (repo) =>
        Effect.gen(function* () {
          const evento = {
            ...dados,
            id: eventoAoVivoIdSchema.parse(crypto.randomUUID()),
            inicio: new Date(dados.inicio),
          };
          yield* repo.inserirEvento(evento);
          const saida = resumo(evento);
          yield* publicar(repo, evento.empresaId, yield* agora, {
            tipo: "evento.agendado",
            payload: saida,
          });
          return saida;
        }),
      ),
    criarSessao: (c: ContextoAutenticado, dados: CriarSessaoAoVivo) =>
      emEmpresaPlataforma(c, "criarSessao", dados.empresaId, (repo) =>
        Effect.gen(function* () {
          yield* repo.evento(dados.eventoId);
          const sessao = {
            ...dados,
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
      emVisibilidade(c, "inscrever", "aluno", (repo, visibilidade) =>
        Effect.gen(function* () {
          const { evento } = yield* detalheVisivel(
            repo,
            eventoId,
            visibilidade,
          );
          const { jornadaId } = evento;
          const confirmadoEm = yield* agora;
          const { empresaId, usuarioId } = c;
          const inscricao = { empresaId, eventoId, usuarioId, confirmadoEm };
          const [inserida] = yield* repo.inscrever(inscricao);
          if (inserida === undefined)
            return yield* repo.ingresso({ eventoId, usuarioId });
          if (eventoEncerrado(resumo(evento), confirmadoEm.getTime())) {
            return yield* new AoVivoConflito({ motivo: "evento_encerrado" });
          }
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
      emVisibilidade(c, "ingresso", "aluno", (repo, visibilidade) =>
        detalheVisivel(repo, eventoId, visibilidade).pipe(
          Effect.andThen(repo.ingresso({ eventoId, usuarioId: c.usuarioId })),
        ),
      ),
    credenciar: (
      c: ContextoAutenticado,
      empresaAlvo: EmpresaId,
      eventoId: EventoAoVivoId,
      codigoQr: CodigoQr,
    ) =>
      emEmpresaPlataforma(c, "credenciar", empresaAlvo, (repo) =>
        agora.pipe(
          Effect.flatMap((em) => repo.credenciar(eventoId, codigoQr, em)),
        ),
      ),
    qrSala: (
      c: ContextoAutenticado,
      id: SessaoId,
      empresaAlvo: EmpresaId | null,
    ) => {
      const emitir = (repo: Repo) =>
        repo.sessao(id).pipe(
          Effect.flatMap(abrirJanelaQr),
          Effect.flatMap((janela) => prazoQr(qr.emitir(janela))),
        );
      return empresaAlvo === null
        ? em(c, "qrSala", "plataforma", emitir)
        : emEmpresaPlataforma(c, "qrSala", empresaAlvo, emitir);
    },
    registrarPresencaQr: (
      c: ContextoAutenticado,
      id: SessaoId,
      codigoQr: CodigoQr,
    ) =>
      emVisibilidade(c, "registrarPresencaQr", "aluno", (repo, visibilidade) =>
        Effect.gen(function* () {
          const sessao = yield* sessaoVisivel(repo, id, visibilidade);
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
      emVisibilidade(c, "abrirLink", "aluno", (repo, visibilidade) =>
        Effect.gen(function* () {
          const sessao = yield* sessaoVisivel(repo, id, visibilidade);
          const { link } = sessao;
          if (link === null)
            return yield* new AoVivoConflito({ motivo: "sem_link" });
          const registradaEm = yield* agora;
          if (!linkEmHorario(mostrarSessao(sessao), registradaEm.getTime()))
            return yield* new AoVivoConflito({ motivo: "fora_da_janela" });
          const presenca = yield* registrarPresenca(repo, sessao, {
            usuarioId: c.usuarioId,
            origem: "link",
            registradaEm,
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
      { empresaId, sessaoId, arquivoId }: AnexarGravacao,
    ) =>
      Effect.gen(function* () {
        yield* autorizar(c, "anexarGravacao", "plataforma");
        // Mídia valida empresa e arquivo confirmado em sua própria fronteira.
        yield* verificarGravacao({ empresaId, arquivoId });
        return yield* operarNoAlvo(c, empresaId, (repo) =>
          Effect.gen(function* () {
            const [atualizada] = yield* repo.anexar(sessaoId, arquivoId);
            if (atualizada === undefined)
              return mostrarSessao(yield* repo.sessao(sessaoId));
            const { eventoId, jornadaId, cursoId, aulaId, titulo } = atualizada;
            yield* publicar(repo, empresaId, yield* agora, {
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
        );
      }),
  };
};
