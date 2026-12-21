import { caminhoLeituraMidia } from "./packages/servidor/modulos/midia/leitura";
import servidor from "./packages/servidor/src/worker";
import type { WorkerEnv } from "./alchemy.run";
import interfaceSSR from "./packages/ui/src/entrada-ssr";

export {
  AgendaMind,
  HashSenha,
  NotificacoesDaEmpresa,
  QrSessao,
} from "./packages/servidor/src/worker";

export default {
  fetch(request: Request, env: WorkerEnv) {
    const caminho = new URL(request.url).pathname;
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
