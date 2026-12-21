import {
  nomeBancoDaIssue,
  hostPostgresLocal,
  portaPostgresLocal,
} from "../../servidor/src/banco/config-local";
import { Effect } from "effect";

import {
  carregarDemonstracao,
  lerConfiguracaoCarga,
} from "./carga-demonstracao";

const configuracao = lerConfiguracaoCarga();
const bancoLocal = Effect.runSync(nomeBancoDaIssue(process.env["MIND_ISSUE"]));
const destino = `${hostPostgresLocal}:${portaPostgresLocal}/${bancoLocal}`;

await import("../../servidor/src/banco/reset-local");
await carregarDemonstracao(configuracao, {
  url: `postgres://mind_app@${destino}`,
  urlCarga: `postgres://postgres@${destino}`,
  nome: bancoLocal,
});
