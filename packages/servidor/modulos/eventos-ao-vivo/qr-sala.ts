import {
  codigoQrSchema,
  type CodigoQr,
  type QrSala,
  type UsuarioId,
} from "@mind/contrato";
import { DurableObject } from "cloudflare:workers";
import { Effect } from "effect";

import {
  AoVivoConflito,
  AoVivoFalhaCoordenacao,
  type CoordenadorQrSala,
  type JanelaQr,
} from "./servico";

const ROTACAO_MS = 3 * 60_000;
type Disponivel<T> = { readonly estado: "ok"; readonly valor: T };
type Indisponivel = {
  readonly estado: "negado";
  readonly motivo: "fora_da_janela" | "qr_invalido";
};
type RespostaQr<T> = Disponivel<T> | Indisponivel;
type CodigoVigente = { readonly codigoQr: CodigoQr; readonly expiraMs: number };

export class QrSessao extends DurableObject {
  emitir(janela: JanelaQr): Promise<RespostaQr<QrSala>> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const agora = Date.now();
      const { inicioMs, fimMs, sessaoId } = janela;
      if (agora < inicioMs || agora >= fimMs) {
        return { estado: "negado", motivo: "fora_da_janela" };
      }

      const vigente = this.ctx.storage.kv.get<CodigoVigente>("qr");
      if (vigente !== undefined && agora < vigente.expiraMs) {
        return {
          estado: "ok",
          valor: {
            sessaoId,
            codigoQr: vigente.codigoQr,
            expiraEm: new Date(vigente.expiraMs).toISOString(),
          },
        };
      }

      await this.ctx.storage.setAlarm(fimMs);
      const emitidoEm = Date.now();
      if (emitidoEm >= fimMs)
        return { estado: "negado", motivo: "fora_da_janela" };
      const codigoQr = codigoQrSchema.parse(crypto.randomUUID());
      const proximaRotacao =
        inicioMs +
        (Math.floor((emitidoEm - inicioMs) / ROTACAO_MS) + 1) * ROTACAO_MS;
      const expiraMs = Math.min(fimMs, proximaRotacao);
      this.ctx.storage.kv.put("qr", {
        codigoQr,
        expiraMs,
      } satisfies CodigoVigente);
      return {
        estado: "ok",
        valor: {
          sessaoId,
          codigoQr,
          expiraEm: new Date(expiraMs).toISOString(),
        },
      };
    });
  }

  aceitar(
    janela: JanelaQr,
    usuarioId: UsuarioId,
    codigoQr: CodigoQr,
  ): RespostaQr<number> {
    const agora = Date.now();
    if (agora < janela.inicioMs || agora >= janela.fimMs) {
      return { estado: "negado", motivo: "fora_da_janela" };
    }

    return this.ctx.storage.transactionSync(() => {
      const vigente = this.ctx.storage.kv.get<CodigoVigente>("qr");
      if (
        vigente === undefined ||
        vigente.codigoQr !== codigoQr ||
        agora >= vigente.expiraMs
      ) {
        return { estado: "negado", motivo: "qr_invalido" };
      }
      const chave = `presenca:${usuarioId}`;
      const primeira = this.ctx.storage.kv.get<number>(chave);
      if (primeira !== undefined) return { estado: "ok", valor: primeira };
      // Coordena tentativas; a presença definitiva só existe no commit do Postgres.
      this.ctx.storage.kv.put(chave, agora);
      return { estado: "ok", valor: agora };
    });
  }

  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}

const chamar = <A>(operar: () => PromiseLike<RespostaQr<A>>) =>
  Effect.tryPromise({
    try: operar,
    catch: (cause) =>
      new AoVivoFalhaCoordenacao({
        cause:
          cause instanceof Error
            ? cause
            : new Error("Falha no transporte do QR", { cause }),
      }),
  }).pipe(
    Effect.flatMap((r) =>
      r.estado === "ok"
        ? Effect.succeed(r.valor)
        : Effect.fail(new AoVivoConflito({ motivo: r.motivo })),
    ),
  );

export const coordenadorQrDaSessao = (
  namespace: DurableObjectNamespace<QrSessao>,
): CoordenadorQrSala => {
  const stub = ({ empresaId, sessaoId }: JanelaQr) =>
    namespace.getByName(JSON.stringify([empresaId, sessaoId]));
  return {
    emitir: (janela) => chamar(() => stub(janela).emitir(janela)),
    aceitar: (janela, usuarioId, codigoQr) =>
      chamar(() => stub(janela).aceitar(janela, usuarioId, codigoQr)),
  };
};
