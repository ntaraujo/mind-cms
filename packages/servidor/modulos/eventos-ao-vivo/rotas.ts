import { contrato, errosCoordenacaoQr } from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { criarServicoBanco } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { AoVivoNaoEncontrado } from "./repositorio";
import {
  AoVivoConflito,
  AoVivoFalhaCoordenacao,
  AoVivoPrazo,
  AoVivoSemPermissao,
  criarServicoAoVivo,
  type CoordenadorQrSala,
  type ResolverPacoteAoVivo,
  type ResolverEmpresaAoVivo,
  type VerificarGravacaoAoVivo,
} from "./servico";

export interface DependenciasAoVivo {
  readonly banco: ReturnType<typeof criarServicoBanco>;
  readonly qr: CoordenadorQrSala;
  readonly resolverPacote: ResolverPacoteAoVivo;
  readonly resolverEmpresa: ResolverEmpresaAoVivo;
  readonly verificarGravacao: VerificarGravacaoAoVivo;
}
type Erros = {
  readonly SEM_PERMISSAO: (options: { cause: AoVivoSemPermissao }) => Error;
  readonly NAO_ENCONTRADO: (options: { cause: AoVivoNaoEncontrado }) => Error;
  readonly CONFLITO: (options: {
    cause: AoVivoConflito;
    message?: string;
  }) => Error;
};
type Servico = ReturnType<typeof criarServicoAoVivo>;

const mensagemConflito = (erro: AoVivoConflito) => {
  switch (erro.motivo) {
    case "evento_encerrado":
      return "Este encontro já terminou";
    case "sem_sala":
      return "A sessão não tem sala presencial";
    case "sem_link":
      return "A sessão não tem sala online";
    case "fora_da_janela":
      return "A operação está fora do horário disponível para a sessão";
    case "qr_invalido":
      return "Este QR não está vigente para esta sala";
  }
};

const traduzir = (errors: Erros, causa: Error) => {
  if (causa instanceof AoVivoSemPermissao)
    return errors.SEM_PERMISSAO({ cause: causa });
  if (causa instanceof AoVivoNaoEncontrado)
    return errors.NAO_ENCONTRADO({ cause: causa });
  if (causa instanceof AoVivoConflito) {
    return errors.CONFLITO({ cause: causa, message: mensagemConflito(causa) });
  }
  if (causa instanceof ORPCError) return causa;
  return new ORPCError("INTERNAL_SERVER_ERROR", { cause: causa });
};

export const criarRotasAoVivo = (
  { autenticada, comChaveApi }: ReturnType<typeof criarDefinidores>,
  {
    banco,
    qr,
    resolverPacote,
    resolverEmpresa,
    verificarGravacao,
  }: DependenciasAoVivo,
) => {
  const executarServico = <A, E extends Error>(
    corpo: (servico: Servico) => Effect.Effect<A, E>,
    abertura: Effect.Effect<Effect.Success<typeof banco>, AoVivoPrazo>,
  ) =>
    Effect.scoped(
      abertura.pipe(
        Effect.flatMap((db) =>
          corpo(
            criarServicoAoVivo(
              db,
              qr,
              resolverPacote,
              resolverEmpresa,
              verificarGravacao,
            ),
          ),
        ),
      ),
    ).pipe(
      // Prazo da operação inteira: ao vencer, falha por prazo (§2.5).
      Effect.timeoutOrElse({
        duration: "30 seconds",
        orElse: () => Effect.fail(new AoVivoPrazo({ operacao: "rota" })),
      }),
    );
  const executar = <A, E extends Error>(
    errors: Erros,
    corpo: (servico: Servico) => Effect.Effect<A, E>,
  ) =>
    Effect.runPromise(
      executarServico(corpo, banco).pipe(
        Effect.mapError((causa) => traduzir(errors, causa)),
      ),
    );
  const executarQr = <A, E extends Error>(
    errors: Erros,
    corpo: (servico: Servico) => Effect.Effect<A, E>,
  ) =>
    Effect.runPromise(
      executarServico(corpo, banco).pipe(
        Effect.mapError((causa) => {
          if (causa instanceof AoVivoPrazo)
            return new ORPCError("QR_PRAZO_EXCEDIDO", {
              ...errosCoordenacaoQr.QR_PRAZO_EXCEDIDO,
              defined: true,
              cause: causa,
            });
          if (causa instanceof AoVivoFalhaCoordenacao)
            return new ORPCError("QR_INDISPONIVEL", {
              ...errosCoordenacaoQr.QR_INDISPONIVEL,
              defined: true,
              cause: causa,
            });
          return traduzir(errors, causa);
        }),
      ),
    );

  const a = contrato.eventosAoVivo;
  return {
    agenda: autenticada(a.agenda).handler(({ context, errors, input }) =>
      executar(errors, (s) =>
        s.agenda(context, "empresaId" in input ? input.empresaId : null),
      ),
    ),
    agendaDetalhada: autenticada(a.agendaDetalhada).handler(
      ({ context, errors }) =>
        executar(errors, (s) => s.agendaDetalhada(context)),
    ),
    encerrados: autenticada(a.encerrados).handler(
      ({ context, errors, input }) =>
        executar(errors, (s) => s.encerrados(context, input)),
    ),
    daEmpresa: autenticada(a.daEmpresa).handler(({ context, errors }) =>
      executar(errors, (s) => s.daEmpresa(context)),
    ),
    detalhe: autenticada(a.detalhe).handler(({ context, errors, input }) =>
      executar(errors, (s) =>
        s.detalhe(
          context,
          input.eventoId,
          "empresaId" in input ? input.empresaId : null,
        ),
      ),
    ),
    criarEvento: autenticada(a.criarEvento).handler(
      ({ context, errors, input }) =>
        executar(errors, (s) => s.criarEvento(context, input)),
    ),
    criarSessao: autenticada(a.criarSessao).handler(
      ({ context, errors, input }) =>
        executar(errors, (s) => s.criarSessao(context, input)),
    ),
    inscrever: autenticada(a.inscrever).handler(
      ({ context, errors, input, signal }) =>
        Effect.runPromise(
          executarServico(
            (s) => s.inscrever(context, input.eventoId),
            banco.pipe(
              Effect.timeoutOrElse({
                duration: "5 seconds",
                orElse: () =>
                  Effect.fail(new AoVivoPrazo({ operacao: "abrir_banco" })),
              }),
            ),
          ).pipe(Effect.mapError((causa) => traduzir(errors, causa))),
          { signal },
        ),
    ),
    ingresso: autenticada(a.ingresso).handler(({ context, errors, input }) =>
      executar(errors, (s) => s.ingresso(context, input.eventoId)),
    ),
    credenciar: autenticada(a.credenciar).handler(
      ({ context, errors, input }) =>
        executar(errors, (s) =>
          s.credenciar(
            context,
            input.empresaId,
            input.eventoId,
            input.codigoQr,
          ),
        ),
    ),
    qrSala: autenticada(a.qrSala).handler(({ context, errors, input }) =>
      executarQr(errors, (s) =>
        s.qrSala(
          context,
          input.sessaoId,
          "empresaId" in input ? input.empresaId : null,
        ),
      ),
    ),
    registrarPresencaQr: autenticada(a.registrarPresencaQr).handler(
      ({ context, errors, input }) =>
        executarQr(errors, (s) =>
          s.registrarPresencaQr(context, input.sessaoId, input.codigoQr),
        ),
    ),
    abrirLink: autenticada(a.abrirLink).handler(({ context, errors, input }) =>
      executar(errors, (s) => s.abrirLink(context, input.sessaoId)),
    ),
    webhookVideo: comChaveApi(a.webhookVideo).handler(
      ({ context, errors, input }) =>
        executar(errors, (s) => s.webhookVideo(context, input)),
    ),
    anexarGravacao: autenticada(a.anexarGravacao).handler(
      ({ context, errors, input }) =>
        executar(errors, (s) => s.anexarGravacao(context, input)),
    ),
  };
};
