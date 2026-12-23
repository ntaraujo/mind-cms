import { ORPCError } from "@orpc/server";
import { Data, Effect } from "effect";

import type { SaidaEventos } from "./saida";
import {
  codigoQrSchema,
  escopoPresencaVideo,
  eventoEncerrado,
  eventoNoPacote,
  linkEmHorario,
  sessaoNoPacote,
  eventoAoVivoIdSchema,
  sessaoIdSchema,
  eventosAoVivoContrato,
  type ContextoAutenticado,
  type ClienteContrato,
  type Empresa,
  type EmpresaId,
  type EventoAoVivoId,
  type EventoDominioId,
  type IngressoAoVivo,
  type PresencaAoVivo,
  type QrSala,
  type SessaoId,
  type SessaoAoVivo,
  type UsuarioId,
} from "@mind/contrato";

import { paginar } from "./paginacao";
import type {
  eventoAgendadoPayloadSchema,
  gravacaoAnexadaPayloadSchema,
  inscricaoConfirmadaPayloadSchema,
  presencaRegistradaPayloadSchema,
} from "@mind/contrato";

import type { Definidores } from "./contexto";
import {
  type historiaEventosAoVivo,
  type EventoMock,
  type PresencaMock,
  type SessaoMock,
} from "./eventos-ao-vivo-dados";

const MINUTO = 60_000;
const PERIODO_QR = 3 * MINUTO;

const apresentarEvento = (evento: EventoMock["resumo"]) => ({
  id: evento.id,
  jornadaId: evento.jornadaId,
  titulo: evento.titulo,
  inicio: evento.inicio,
  duracaoMinutos: evento.duracaoMinutos,
  modalidade: evento.modalidade,
  local: evento.local,
});

const apresentarSessao = (sessao: SessaoAoVivo) => ({
  id: sessao.id,
  eventoId: sessao.eventoId,
  titulo: sessao.titulo,
  inicio: sessao.inicio,
  fim: sessao.fim,
  jornadaId: sessao.jornadaId,
  cursoId: sessao.cursoId,
  aulaId: sessao.aulaId,
  modalidade: sessao.modalidade,
  sala: sessao.sala,
  gravacaoId: sessao.gravacaoId,
});

const apresentarIngresso = (ingresso: IngressoAoVivo) => ({
  eventoId: ingresso.eventoId,
  codigoQr: ingresso.codigoQr,
  confirmadoEm: ingresso.confirmadoEm,
  credenciadoEm: ingresso.credenciadoEm,
});

const apresentarPresenca = (presenca: PresencaAoVivo) => ({
  sessaoId: presenca.sessaoId,
  registradaEm: presenca.registradaEm,
  origem: presenca.origem,
  duracaoSegundos: presenca.duracaoSegundos,
});

export type FatoEventosAoVivo =
  | {
      tipo: "evento.agendado";
      payload: ReturnType<typeof eventoAgendadoPayloadSchema.parse>;
    }
  | {
      tipo: "inscricao.confirmada";
      payload: ReturnType<typeof inscricaoConfirmadaPayloadSchema.parse>;
    }
  | {
      tipo: "presenca.registrada";
      payload: ReturnType<typeof presencaRegistradaPayloadSchema.parse>;
    }
  | {
      tipo: "gravacao.anexada";
      payload: ReturnType<typeof gravacaoAnexadaPayloadSchema.parse>;
    };

type LerPacote = (id: EmpresaId) => Empresa["pacote"] | undefined;

/** A leitura de empresas pelo cliente do contrato falhou; `causa` é a original. */
export class FalhaLeituraEmpresaEventos extends Data.TaggedError(
  "FalhaLeituraEmpresaEventos",
)<{ readonly causa: unknown }> {}

/** A verificação da gravação na Mídia falhou; `causa` é a original. */
export class FalhaVerificacaoGravacao extends Data.TaggedError(
  "FalhaVerificacaoGravacao",
)<{ readonly causa: unknown }> {}

/** Código público e descartável, só para a história fictícia do navegador. */
const codigoDaJanela = (sessao: SessaoMock, janela: number) =>
  Effect.promise(() =>
    crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(
        `mock-eventos:${sessao.empresaId}:${sessao.sessao.id}:${janela}`,
      ),
    ),
  ).pipe(
    Effect.map((digest) => {
      const resumo = new Uint8Array(digest);
      const hex = Array.from(resumo.slice(0, 16), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      const variante = ((Number.parseInt(hex.charAt(16), 16) & 3) | 8).toString(
        16,
      );
      return codigoQrSchema.parse(
        `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variante}${hex.slice(17, 20)}-${hex.slice(20, 32)}`,
      );
    }),
  );

const ordenar = <T extends { inicio: string; id: string }>(a: T, b: T) =>
  Date.parse(a.inicio) - Date.parse(b.inicio) || a.id.localeCompare(b.id);

export const criarMockEventosAoVivo = (
  { autenticada, comChaveApi }: Definidores,
  lerPacote: LerPacote,
  saida: SaidaEventos,
  alunoDaEmpresa: (empresaId: EmpresaId, usuarioId: UsuarioId) => boolean,
  empresaExiste: (empresaId: EmpresaId) => Effect.Effect<boolean, unknown>,
  verificarGravacao: ClienteContrato["midia"]["verificarGravacao"],
  historia: ReturnType<typeof historiaEventosAoVivo>,
) => {
  const { eventos, sessoes } = historia;
  let { ingressos } = historia;
  let presencas: readonly (PresencaMock & {
    readonly fatoId: EventoDominioId | null;
  })[] = historia.presencas.map((item) => ({ ...item, fatoId: null }));
  const registrarFato = (
    empresaId: EmpresaId,
    em: Date,
    fato: FatoEventosAoVivo,
  ) => saida.registrar(empresaId, em, fato);
  const excluir = (
    evento: FatoDoConsumidor<"sincronas", "eventosAoVivo">,
  ): undefined => {
    const { usuarioId } = evento.payload;
    ingressos = ingressos.filter(
      (item) =>
        item.empresaId !== evento.empresa || item.usuarioId !== usuarioId,
    );
    presencas = presencas.filter(
      (item) =>
        item.empresaId !== evento.empresa || item.usuarioId !== usuarioId,
    );
  };
  const sessoesDoEvento = ({ empresaId, resumo }: EventoMock) =>
    sessoes.filter(
      (item) =>
        item.empresaId === empresaId && item.sessao.eventoId === resumo.id,
    );

  const eventosVisiveis = <E>(
    contexto: ContextoAutenticado,
    modo: "leitura" | "aluno",
    empresaNaoEncontrada: () => E,
  ) =>
    Effect.gen(function* () {
      const daEmpresa = eventos.filter(
        ({ empresaId }) => empresaId === contexto.empresaId,
      );
      if (modo === "leitura" && contexto.papeis.includes("plataforma")) {
        return daEmpresa.map((evento) => ({
          evento,
          sessoes: sessoesDoEvento(evento),
        }));
      }
      const pacote = lerPacote(contexto.empresaId);
      if (pacote === undefined)
        return yield* Effect.fail(empresaNaoEncontrada());
      return daEmpresa.flatMap((evento) => {
        const sessoes = sessoesDoEvento(evento);
        if (
          !eventoNoPacote(
            pacote,
            evento.resumo,
            sessoes.map(({ sessao }) => sessao),
          )
        ) {
          return [];
        }
        return [
          {
            evento,
            sessoes: sessoes.filter(({ sessao }) =>
              sessaoNoPacote(pacote, sessao),
            ),
          },
        ];
      });
    });

  const eventoVisivel = <E>(
    contexto: ContextoAutenticado,
    id: EventoAoVivoId,
    modo: "leitura" | "aluno",
    empresaNaoEncontrada: () => E,
  ) =>
    eventosVisiveis(contexto, modo, empresaNaoEncontrada).pipe(
      Effect.map((visiveis) =>
        visiveis.find(({ evento }) => evento.resumo.id === id),
      ),
    );

  const sessaoVisivel = <E>(
    contexto: ContextoAutenticado,
    id: SessaoId,
    empresaNaoEncontrada: () => E,
  ) =>
    eventosVisiveis(contexto, "aluno", empresaNaoEncontrada).pipe(
      Effect.map((visiveis) =>
        visiveis
          .flatMap(({ sessoes }) => sessoes)
          .find(({ sessao }) => sessao.id === id),
      ),
    );

  const eventoDaEmpresa = (empresaId: EmpresaId, id: EventoAoVivoId) =>
    eventos.find(
      (item) => item.empresaId === empresaId && item.resumo.id === id,
    );

  const sessaoDaEmpresa = (empresaId: EmpresaId, id: SessaoId) =>
    sessoes.find(
      (item) => item.empresaId === empresaId && item.sessao.id === id,
    );

  const ingressoDe = (
    { empresaId, usuarioId }: ContextoAutenticado,
    eventoId: EventoAoVivoId,
  ) =>
    ingressos.find(
      (i) =>
        i.empresaId === empresaId &&
        i.usuarioId === usuarioId &&
        i.ingresso.eventoId === eventoId,
    )?.ingresso;

  const novaPresenca = (
    {
      empresaId,
      usuarioId,
    }: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
    { sessao }: SessaoMock,
    origem: PresencaAoVivo["origem"],
    agora: Date,
    duracaoSegundos: PresencaAoVivo["duracaoSegundos"],
  ): PresencaAoVivo => {
    const atual = presencas.find(
      (item) =>
        item.empresaId === empresaId &&
        item.usuarioId === usuarioId &&
        item.presenca.sessaoId === sessao.id,
    );
    if (atual !== undefined) {
      if (
        duracaoSegundos !== null &&
        (atual.presenca.duracaoSegundos === null ||
          duracaoSegundos > atual.presenca.duracaoSegundos)
      ) {
        atual.presenca = { ...atual.presenca, duracaoSegundos };
      }
      return apresentarPresenca(atual.presenca);
    }
    const presenca: PresencaAoVivo = {
      sessaoId: sessao.id,
      registradaEm: agora.toISOString(),
      origem,
      duracaoSegundos,
    };
    const { eventoId, jornadaId, cursoId, aulaId } = sessao;
    saida.registrarComFato(
      empresaId,
      agora,
      {
        tipo: "presenca.registrada",
        payload: { eventoId, jornadaId, cursoId, aulaId, usuarioId },
      },
      (fatoId) => {
        presencas = [...presencas, { empresaId, usuarioId, presenca, fatoId }];
      },
    );
    return apresentarPresenca(presenca);
  };

  const qrDaSala = (
    item: SessaoMock,
    agora: number,
  ): Effect.Effect<QrSala | null> => {
    const { inicio, fim, sala, id: sessaoId } = item.sessao;
    const fimMs = Date.parse(fim);
    if (sala === null || agora < Date.parse(inicio) || agora >= fimMs)
      return Effect.succeed(null);
    const janela = Math.floor(agora / PERIODO_QR);
    const validade = Math.min((janela + 1) * PERIODO_QR, fimMs);
    return codigoDaJanela(item, janela).pipe(
      Effect.map((codigoQr) => ({
        sessaoId,
        codigoQr,
        expiraEm: new Date(validade).toISOString(),
      })),
    );
  };

  const autorizarAlvo = <ESem, ENao>(
    contexto: ContextoAutenticado,
    empresaId: EmpresaId,
    errors: { SEM_PERMISSAO: () => ESem; NAO_ENCONTRADO: () => ENao },
  ) =>
    Effect.gen(function* () {
      if (!contexto.papeis.includes("plataforma"))
        return yield* Effect.fail(errors.SEM_PERMISSAO());
      const existe = yield* empresaExiste(empresaId).pipe(
        Effect.mapError((causa) => new FalhaLeituraEmpresaEventos({ causa })),
      );
      if (!existe) return yield* Effect.fail(errors.NAO_ENCONTRADO());
    });

  const rotas = eventosAoVivoContrato;
  const router = {
    agenda: autenticada(rotas.agenda).handler(({ context, errors, input }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const agoraMs = Date.now();
          if ("empresaId" in input) {
            yield* autorizarAlvo(context, input.empresaId, errors);
            return eventos
              .filter(({ empresaId }) => empresaId === input.empresaId)
              .map(({ resumo }) => apresentarEvento(resumo))
              .filter((resumo) => !eventoEncerrado(resumo, agoraMs))
              .sort(ordenar);
          }
          if (context.papeis.length === 0)
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          const visiveis = yield* eventosVisiveis(
            context,
            "leitura",
            errors.NAO_ENCONTRADO,
          );
          return visiveis
            .map(({ evento }) => apresentarEvento(evento.resumo))
            .filter((resumo) => !eventoEncerrado(resumo, agoraMs))
            .sort(ordenar);
        }),
      ),
    ),
    agendaDetalhada: autenticada(rotas.agendaDetalhada).handler(
      ({ context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (context.papeis.length === 0)
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const agoraMs = Date.now();
            const visiveis = yield* eventosVisiveis(
              context,
              "leitura",
              errors.NAO_ENCONTRADO,
            );
            return visiveis
              .map(({ evento, sessoes }) => ({
                ...apresentarEvento(evento.resumo),
                sessoes: sessoes
                  .map(({ sessao }) => apresentarSessao(sessao))
                  .sort(ordenar),
              }))
              .filter((detalhe) => !eventoEncerrado(detalhe, agoraMs))
              .sort(ordenar);
          }),
        ),
    ),
    encerrados: autenticada(rotas.encerrados).handler(
      ({ context, errors, input }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (context.papeis.length === 0)
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const agoraMs = Date.now();
            const visiveis = yield* eventosVisiveis(
              context,
              "leitura",
              errors.NAO_ENCONTRADO,
            );
            return paginar(
              visiveis
                .map(({ evento }) => apresentarEvento(evento.resumo))
                .filter((resumo) => eventoEncerrado(resumo, agoraMs)),
              (resumo) => ({ instante: resumo.inicio, id: resumo.id }),
              input,
            );
          }),
        ),
    ),
    daEmpresa: autenticada(rotas.daEmpresa).handler(({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("admin"))
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          return eventos
            .filter(({ empresaId }) => empresaId === context.empresaId)
            .map(({ resumo }) => apresentarEvento(resumo))
            .sort(ordenar);
        }),
      ),
    ),
    detalhe: autenticada(rotas.detalhe).handler(({ context, input, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (context.papeis.length === 0)
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          const dados =
            "empresaId" in input
              ? yield* autorizarAlvo(context, input.empresaId, errors).pipe(
                  Effect.map(() => {
                    const evento = eventoDaEmpresa(
                      input.empresaId,
                      input.eventoId,
                    );
                    return evento === undefined
                      ? undefined
                      : { evento, sessoes: sessoesDoEvento(evento) };
                  }),
                )
              : yield* eventoVisivel(
                  context,
                  input.eventoId,
                  "leitura",
                  errors.NAO_ENCONTRADO,
                );
          if (dados === undefined)
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          return {
            ...apresentarEvento(dados.evento.resumo),
            sessoes: dados.sessoes
              .map(({ sessao }) => apresentarSessao(sessao))
              .sort(ordenar),
          };
        }),
      ),
    ),
    criarEvento: autenticada(rotas.criarEvento).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const { empresaId, ...dados } = input;
            yield* autorizarAlvo(context, empresaId, errors);
            const resumo = {
              ...dados,
              id: eventoAoVivoIdSchema.parse(crypto.randomUUID()),
            };
            eventos.push({ empresaId, resumo });
            registrarFato(empresaId, new Date(), {
              tipo: "evento.agendado",
              payload: resumo,
            });
            return apresentarEvento(resumo);
          }),
        ),
    ),
    criarSessao: autenticada(rotas.criarSessao).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const { empresaId, link, ...dados } = input;
            yield* autorizarAlvo(context, empresaId, errors);
            if (eventoDaEmpresa(empresaId, input.eventoId) === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            const sessao: SessaoAoVivo = {
              ...dados,
              id: sessaoIdSchema.parse(crypto.randomUUID()),
              gravacaoId: null,
            };
            sessoes.push({ empresaId, sessao, link });
            return apresentarSessao(sessao);
          }),
        ),
    ),
    inscrever: autenticada(rotas.inscrever).handler(
      ({ context, input, errors, signal }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (signal?.aborted === true) return yield* Effect.interrupt;
            if (!context.papeis.includes("aluno"))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const { eventoId } = input;
            const dados = yield* eventoVisivel(
              context,
              eventoId,
              "aluno",
              errors.NAO_ENCONTRADO,
            );
            if (dados === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            const existente = ingressoDe(context, eventoId);
            if (existente !== undefined) return apresentarIngresso(existente);
            const agora = new Date();
            const { jornadaId } = dados.evento.resumo;
            if (eventoEncerrado(dados.evento.resumo, agora.getTime()))
              return yield* Effect.fail(
                errors.CONFLITO({ message: "Este encontro já terminou" }),
              );
            const ingresso: IngressoAoVivo = {
              eventoId,
              codigoQr: codigoQrSchema.parse(crypto.randomUUID()),
              confirmadoEm: agora.toISOString(),
              credenciadoEm: null,
            };
            const { empresaId, usuarioId } = context;
            ingressos.push({ empresaId, usuarioId, ingresso });
            registrarFato(empresaId, agora, {
              tipo: "inscricao.confirmada",
              payload: { eventoId, jornadaId, usuarioId },
            });
            return apresentarIngresso(ingresso);
          }),
        ),
    ),
    ingresso: autenticada(rotas.ingresso).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("aluno"))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const visivel = yield* eventoVisivel(
              context,
              input.eventoId,
              "aluno",
              errors.NAO_ENCONTRADO,
            );
            if (visivel === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            const ingresso = ingressoDe(context, input.eventoId);
            if (ingresso === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            return apresentarIngresso(ingresso);
          }),
        ),
    ),
    credenciar: autenticada(rotas.credenciar).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            yield* autorizarAlvo(context, input.empresaId, errors);
            const registro = ingressos.find(
              ({ empresaId, ingresso }) =>
                empresaId === input.empresaId &&
                ingresso.eventoId === input.eventoId &&
                ingresso.codigoQr === input.codigoQr,
            );
            if (registro === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            if (registro.ingresso.credenciadoEm === null) {
              registro.ingresso = {
                ...registro.ingresso,
                credenciadoEm: new Date().toISOString(),
              };
            }
            return apresentarIngresso(registro.ingresso);
          }),
        ),
    ),
    qrSala: autenticada(rotas.qrSala).handler(({ context, input, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const empresaAlvo =
            "empresaId" in input ? input.empresaId : context.empresaId;
          if ("empresaId" in input) {
            yield* autorizarAlvo(context, empresaAlvo, errors);
          } else if (!context.papeis.includes("plataforma")) {
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          const sessao = sessaoDaEmpresa(empresaAlvo, input.sessaoId);
          if (sessao === undefined)
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          const qr = yield* qrDaSala(sessao, Date.now());
          if (qr === null)
            return yield* Effect.fail(
              errors.CONFLITO({
                message:
                  "O QR da sala só existe no horário da sessão presencial",
              }),
            );
          return qr;
        }),
      ),
    ),
    registrarPresencaQr: autenticada(rotas.registrarPresencaQr).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("aluno"))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const sessao = yield* sessaoVisivel(
              context,
              input.sessaoId,
              errors.NAO_ENCONTRADO,
            );
            if (sessao === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            const agora = new Date();
            const qr = yield* qrDaSala(sessao, agora.getTime());
            if (
              qr === null ||
              qr.codigoQr !== input.codigoQr ||
              Date.now() >= Date.parse(qr.expiraEm)
            )
              return yield* Effect.fail(
                errors.CONFLITO({
                  message: "Este QR não está vigente para esta sala",
                }),
              );
            return novaPresenca(context, sessao, "qr_sala", agora, null);
          }),
        ),
    ),
    abrirLink: autenticada(rotas.abrirLink).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("aluno"))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const item = yield* sessaoVisivel(
              context,
              input.sessaoId,
              errors.NAO_ENCONTRADO,
            );
            if (item === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            const { link, sessao } = item;
            if (link === null)
              return yield* Effect.fail(
                errors.CONFLITO({ message: "Esta sessão não tem sala online" }),
              );
            const agora = new Date();
            if (!linkEmHorario(sessao, agora.getTime()))
              return yield* Effect.fail(
                errors.CONFLITO({
                  message:
                    "A sala online fica disponível dos 15 minutos antes do início até o fim da sessão",
                }),
              );
            return {
              link,
              presenca: novaPresenca(context, item, "link", agora, null),
            };
          }),
        ),
    ),
    webhookVideo: comChaveApi(rotas.webhookVideo).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.escopos.includes(escopoPresencaVideo))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const item = sessaoDaEmpresa(context.empresaId, input.sessaoId);
            if (
              item === undefined ||
              !alunoDaEmpresa(context.empresaId, input.usuarioId)
            )
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            if (item.link === null)
              return yield* Effect.fail(
                errors.CONFLITO({ message: "Esta sessão não tem sala online" }),
              );
            return novaPresenca(
              { empresaId: context.empresaId, usuarioId: input.usuarioId },
              item,
              "webhook",
              new Date(input.entradaEm),
              input.duracaoSegundos,
            );
          }),
        ),
    ),
    anexarGravacao: autenticada(rotas.anexarGravacao).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("plataforma"))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            yield* Effect.tryPromise({
              try: (signal) =>
                verificarGravacao(
                  { empresaId: input.empresaId, arquivoId: input.arquivoId },
                  { signal },
                ),
              catch: (causa) =>
                causa instanceof ORPCError && causa.code === "NAO_ENCONTRADO"
                  ? errors.NAO_ENCONTRADO({ cause: causa })
                  : new FalhaVerificacaoGravacao({ causa }),
            });
            const item = sessaoDaEmpresa(input.empresaId, input.sessaoId);
            if (item === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            if (item.sessao.gravacaoId === input.arquivoId)
              return apresentarSessao(item.sessao);
            const sessao = { ...item.sessao, gravacaoId: input.arquivoId };
            item.sessao = sessao;
            const {
              id: sessaoId,
              eventoId,
              jornadaId,
              cursoId,
              aulaId,
              titulo,
            } = sessao;
            registrarFato(input.empresaId, new Date(), {
              tipo: "gravacao.anexada",
              payload: {
                sessaoId,
                eventoId,
                jornadaId,
                cursoId,
                aulaId,
                titulo,
                arquivoId: input.arquivoId,
              },
            });
            return apresentarSessao(sessao);
          }),
        ),
    ),
  };
  return { router, excluir };
};
import type { FatoDoConsumidor } from "@mind/contrato";
