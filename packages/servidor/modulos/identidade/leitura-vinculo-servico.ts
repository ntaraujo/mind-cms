import type { EmpresaId, UsuarioId } from "@mind/contrato";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { ErroIdentidade } from "./auth";

export const criarLeituraVinculoAtivo =
  (transacao: TransacaoComContexto) =>
  (empresaId: EmpresaId, usuarioId: UsuarioId) =>
    transacao
      .transacaoAninhada((tx) =>
        Effect.gen(function* () {
          const anterior = yield* tx.consultas.execute<{
            empresa: string | null;
            usuario: string | null;
          }>(
            sql`select current_setting('app.identidade_vinculo_empresa', true) as empresa, current_setting('app.identidade_vinculo_usuario', true) as usuario`,
          );
          const [configuracao] = anterior.rows;
          if (configuracao === undefined) {
            return yield* new ErroIdentidade({
              causa: new Error("Configuração de vínculo não retornada"),
            });
          }
          yield* tx.consultas.execute(
            sql`select set_config('app.identidade_vinculo_empresa', ${empresaId}, true), set_config('app.identidade_vinculo_usuario', ${usuarioId}, true)`,
          );
          const resultado = yield* tx.consultas.execute(
            sql`select public.identidade_vinculo_ativo() as ativo`,
          );
          const [linha] = resultado.rows;
          if (linha === undefined || typeof linha["ativo"] !== "boolean") {
            return yield* new ErroIdentidade({
              causa: new Error("Resultado inválido de leitura de vínculo"),
            });
          }
          yield* tx.consultas.execute(
            sql`select set_config('app.identidade_vinculo_empresa', ${configuracao.empresa}, true), set_config('app.identidade_vinculo_usuario', ${configuracao.usuario}, true)`,
          );
          return linha["ativo"];
        }),
      )
      .pipe(
        Effect.mapError((causa) =>
          causa instanceof ErroIdentidade
            ? causa
            : new ErroIdentidade({ causa }),
        ),
      );
