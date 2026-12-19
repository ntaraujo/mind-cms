import { contrato } from "@mind/contrato";
import { Effect } from "effect";

import type { criarServicoBanco } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { AoVivoNaoEncontrado } from "./repositorio";
import {
  AoVivoConflito,
  AoVivoSemPermissao,
  criarServicoAoVivo,
  type CoordenadorQrSala,
} from "./servico";

export interface DependenciasAoVivo {
  readonly banco: ReturnType<typeof criarServicoBanco>;
  readonly qr: CoordenadorQrSala;
}
type Erros = {
  readonly SEM_PERMISSAO: (options: { cause: unknown }) => Error;
  readonly NAO_ENCONTRADO: (options: { cause: unknown }) => Error;
  readonly CONFLITO: (options: { cause: unknown }) => Error;
};

export const criarRotasAoVivo = (
  { autenticada, comChaveApi }: ReturnType<typeof criarDefinidores>,
  { banco, qr }: DependenciasAoVivo,
) => {
  const executar = <A, E>(
    errors: Erros,
    corpo: (
      servico: ReturnType<typeof criarServicoAoVivo>,
    ) => Effect.Effect<A, E>,
  ) =>
    Effect.runPromise(
      Effect.scoped(
        banco.pipe(
          Effect.flatMap((db) => corpo(criarServicoAoVivo(db, qr))),
          Effect.catchIf(
            (e) => e instanceof AoVivoSemPermissao,
            (cause) => Effect.fail(errors.SEM_PERMISSAO({ cause })),
          ),
          Effect.catchIf(
            (e) => e instanceof AoVivoNaoEncontrado,
            (cause) => Effect.fail(errors.NAO_ENCONTRADO({ cause })),
          ),
          Effect.catchIf(
            (e) => e instanceof AoVivoConflito,
            (cause) => Effect.fail(errors.CONFLITO({ cause })),
          ),
        ),
      ),
    );

  const a = contrato.eventosAoVivo;
  return {
    agenda: autenticada(a.agenda).handler(({ context, errors }) =>
      executar(errors, (s) => s.agenda(context)),
    ),
    detalhe: autenticada(a.detalhe).handler(({ context, errors, input }) =>
      executar(errors, (s) => s.detalhe(context, input.eventoId)),
    ),
    criarEvento: autenticada(a.criarEvento).handler(
      ({ context, errors, input }) =>
        executar(errors, (s) => s.criarEvento(context, input)),
    ),
    criarSessao: autenticada(a.criarSessao).handler(
      ({ context, errors, input }) =>
        executar(errors, (s) => s.criarSessao(context, input)),
    ),
    inscrever: autenticada(a.inscrever).handler(({ context, errors, input }) =>
      executar(errors, (s) => s.inscrever(context, input.eventoId)),
    ),
    ingresso: autenticada(a.ingresso).handler(({ context, errors, input }) =>
      executar(errors, (s) => s.ingresso(context, input.eventoId)),
    ),
    credenciar: autenticada(a.credenciar).handler(
      ({ context, errors, input }) =>
        executar(errors, (s) =>
          s.credenciar(context, input.eventoId, input.codigoQr),
        ),
    ),
    qrSala: autenticada(a.qrSala).handler(({ context, errors, input }) =>
      executar(errors, (s) => s.qrSala(context, input.sessaoId)),
    ),
    registrarPresencaQr: autenticada(a.registrarPresencaQr).handler(
      ({ context, errors, input }) =>
        executar(errors, (s) =>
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
