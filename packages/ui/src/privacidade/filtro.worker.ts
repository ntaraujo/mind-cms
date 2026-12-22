import { env, pipeline } from "@huggingface/transformers";
import ortMjs from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import ortWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

import {
  CAMINHO_FILTRO,
  MODELO_FILTRO,
  PRECISAO_FILTRO,
  pedidoFiltroSchema,
  type EntidadeDetectada,
  type RespostaFiltro,
} from "./protocolo";

/**
 * Worker do filtro de dados pessoais: carrega o modelo uma vez e detecta
 * nomes, endereços, contatos e segredos no texto, sem que ele saia do
 * aparelho. Fala com a tela só pela porta que recebe na primeira mensagem.
 */
env.allowLocalModels = true;
env.localModelPath = CAMINHO_FILTRO;
env.allowRemoteModels = false;

// O runtime do ONNX sai do próprio app, não de uma CDN de terceiros: sem
// isso a biblioteca busca o .mjs e o .wasm no jsDelivr em tempo de uso.
// A variante simples (14 MB) roda o backend WebAssembly; a asyncify (26 MB)
// só serve para WebGPU e passa do limite de 25 MiB por arquivo dos assets
// estáticos da Cloudflare, então o .wasm nunca chegava ao aparelho. Sem o
// runtime, o pedido de carregar responde a falha à tela.
const runtimeWasm = env.backends.onnx.wasm;
if (runtimeWasm !== undefined) {
  runtimeWasm.wasmPaths = { mjs: ortMjs, wasm: ortWasm };
}

const carregarDetector = async (
  porta: MessagePort,
): Promise<(texto: string) => Promise<readonly EntidadeDetectada[]>> => {
  // WebAssembly em todo aparelho: o modelo é pequeno o bastante para a CPU,
  // e o resultado não depende de o navegador ter GPU.
  const dispositivo = "wasm";
  const detector = await pipeline("token-classification", MODELO_FILTRO, {
    device: dispositivo,
    dtype: PRECISAO_FILTRO,
    progress_callback: (andamento) => {
      if (andamento.status === "progress") {
        responder(porta, {
          tipo: "progresso",
          arquivo: andamento.file,
          carregado: andamento.loaded,
          total: andamento.total,
        });
      }
    },
  });
  responder(porta, { tipo: "pronto", dispositivo });
  return async (texto) => {
    const saida = await detector(texto, { aggregation_strategy: "simple" });
    return saida.flatMap((item) => {
      const trecho = item.word.trim();
      return trecho === ""
        ? []
        : [{ rotulo: item.entity_group, trecho, confianca: item.score }];
    });
  };
};

const responder = (porta: MessagePort, resposta: RespostaFiltro) => {
  porta.postMessage(resposta);
};

const motivoDe = (erro: unknown) =>
  erro instanceof Error ? erro.message : String(erro);

addEventListener("message", (inicial: MessageEvent) => {
  const [porta] = inicial.ports;
  if (porta === undefined) return;
  let detector: ReturnType<typeof carregarDetector> | null = null;

  porta.addEventListener("message", (evento: MessageEvent) => {
    const lido = pedidoFiltroSchema.safeParse(evento.data);
    if (!lido.success) {
      // Sem um pedido legível não há a quem responder: a conexão inteira falha.
      responder(porta, {
        tipo: "falhou",
        motivo: `Pedido ao filtro fora do protocolo: ${lido.error.message}`,
      });
      return;
    }
    const pedido = lido.data;
    switch (pedido.tipo) {
      case "carregar": {
        if (detector !== null) return;
        if (runtimeWasm === undefined) {
          responder(porta, {
            tipo: "falhou",
            motivo: "O runtime WebAssembly do ONNX não está disponível",
          });
          return;
        }
        detector = carregarDetector(porta);
        detector.catch((erro: unknown) => {
          // Falha explícita: a tela mostra a causa e o aluno decide tentar de novo.
          detector = null;
          responder(porta, { tipo: "falhou", motivo: motivoDe(erro) });
        });
        return;
      }
      case "detectar": {
        if (detector === null) {
          responder(porta, {
            tipo: "falhou_deteccao",
            id: pedido.id,
            motivo: "O filtro ainda não foi carregado",
          });
          return;
        }
        detector
          .then((detectar) => detectar(pedido.texto))
          .then(
            (entidades) =>
              responder(porta, {
                tipo: "detectado",
                id: pedido.id,
                entidades: [...entidades],
              }),
            (erro: unknown) =>
              responder(porta, {
                tipo: "falhou_deteccao",
                id: pedido.id,
                motivo: motivoDe(erro),
              }),
          );
        return;
      }
    }
  });
  porta.start();
});
