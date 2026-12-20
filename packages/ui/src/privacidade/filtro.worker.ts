import { env, pipeline } from "@huggingface/transformers";
import ortMjs from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import ortWasm from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";

import {
  MODELO_FILTRO,
  pedidoFiltroSchema,
  type EntidadeDetectada,
  type RespostaFiltro,
} from "./protocolo";

/**
 * Worker do filtro de dados pessoais: carrega o modelo uma vez e detecta
 * nomes, endereços, contatos e segredos no texto, sem que ele saia do
 * aparelho. Fala com a tela só pela porta que recebe na primeira mensagem.
 */
env.allowLocalModels = false;

// O runtime do ONNX sai do próprio app, não de uma CDN de terceiros: sem
// isso a biblioteca busca o .mjs e o .wasm no jsDelivr em tempo de uso.
const onnx = env.backends.onnx;
if (onnx.wasm === undefined) {
  throw new Error("O runtime WebAssembly do ONNX não está disponível");
}
onnx.wasm.wasmPaths = { mjs: ortMjs, wasm: ortWasm };

/**
 * WebGPU só quando o navegador entrega um adaptador de verdade; ter
 * `navigator.gpu` não basta (o Chrome expõe o objeto mesmo sem GPU útil).
 * O dispositivo escolhido aparece na tela junto com o estado do filtro.
 */
const temAdaptadorWebGpu = async (): Promise<boolean> => {
  if (!("gpu" in navigator)) return false;
  const gpu: unknown = navigator.gpu;
  if (
    typeof gpu !== "object" ||
    gpu === null ||
    !("requestAdapter" in gpu) ||
    typeof gpu.requestAdapter !== "function"
  ) {
    return false;
  }
  const adaptador: unknown = await gpu.requestAdapter();
  return adaptador !== null;
};

const carregarDetector = async (
  porta: MessagePort,
): Promise<(texto: string) => Promise<readonly EntidadeDetectada[]>> => {
  const dispositivo = (await temAdaptadorWebGpu()) ? "webgpu" : "wasm";
  const detector = await pipeline("token-classification", MODELO_FILTRO, {
    device: dispositivo,
    dtype: "q4",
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
    const pedido = pedidoFiltroSchema.parse(evento.data);
    switch (pedido.tipo) {
      case "carregar": {
        if (detector !== null) return;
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
