import { caminhoLeituraMidia } from "./packages/servidor/modulos/midia/leitura";
import { lerCaminhoSelo } from "./packages/servidor/modulos/progresso/previa-selo";
import servidor, {
  atenderImagemSelo,
  atenderPreviaSelo,
} from "./packages/servidor/src/worker";
import type { WorkerEnv } from "./alchemy.run";
import { Effect } from "effect";
import interfaceSSR from "./packages/ui/src/entrada-ssr";

export {
  AgendaMind,
  HashSenha,
  NotificacoesDaEmpresa,
  QrSessao,
} from "./packages/servidor/src/worker";

export default {
  fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext) {
    const caminho = new URL(request.url).pathname;
    // O selo público ganha a prévia (tags e imagem) feita no servidor, porque
    // quem lê o link para mostrar a prévia não roda o JavaScript da página.
    const selo = request.method === "GET" ? lerCaminhoSelo(caminho) : null;
    if (selo !== null) {
      return selo.tipo === "imagem"
        ? atenderImagemSelo(request, env, selo.codigoSelo, (tarefa) =>
            ctx.waitUntil(Effect.runPromise(tarefa)),
          )
        : atenderPreviaSelo(request, env, selo.codigoSelo, (pedido) =>
            interfaceSSR.fetch(pedido),
          );
    }
    if (
      caminho === "/rpc" ||
      caminho.startsWith("/rpc/") ||
      caminho === caminhoLeituraMidia
    ) {
      return servidor.fetch(request, env);
    }
    return interfaceSSR.fetch(request);
  },
  queue: servidor.queue,
};
