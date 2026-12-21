import type {
  AulaId,
  ClienteContrato,
  TitularProgresso,
  TrechoAssistido,
} from "@mind/contrato";

import { comPrazo } from "./prazo";

const prazoMs = 120_000;

export const criarFilaProgressoVideo = () => {
  const origem = crypto.randomUUID();
  const aulas = new Map<string, { fila: Promise<void>; sequencia: number }>();

  const estado = (titular: TitularProgresso, aulaId: AulaId) => {
    const chave = JSON.stringify([
      titular.empresaId,
      titular.usuarioId,
      aulaId,
    ]);
    const existente = aulas.get(chave);
    if (existente !== undefined) return existente;
    const criado = { fila: Promise.resolve(), sequencia: 0 };
    aulas.set(chave, criado);
    return criado;
  };

  return {
    ler: (
      cliente: ClienteContrato,
      titular: TitularProgresso,
      aulaId: AulaId,
    ) => {
      const atual = estado(titular, aulaId);
      const operacao = atual.fila.then(async () => {
        const progresso = await comPrazo(
          prazoMs,
          "Prazo esgotado ao ler o progresso da aula",
          (signal) => cliente.progresso.daAula({ aulaId, titular }, { signal }),
        );
        atual.sequencia += 1;
        return { progresso, origem, sequencia: atual.sequencia };
      });
      atual.fila = operacao.then(
        () => {},
        () => {},
      );
      return operacao;
    },
    registrar: (
      cliente: ClienteContrato,
      titular: TitularProgresso,
      aulaId: AulaId,
      posicaoSegundos: number,
      trechos: Promise<readonly TrechoAssistido[]>,
    ) => {
      const atual = estado(titular, aulaId);
      const operacao = atual.fila.then(async () => {
        const trechosPreparados = await trechos;
        const resultado = await comPrazo(
          prazoMs,
          "Prazo esgotado ao registrar o avanço",
          (signal) =>
            cliente.progresso.registrarAvancoVideo(
              { aulaId, titular, posicaoSegundos, trechos: trechosPreparados },
              { signal },
            ),
        );
        atual.sequencia += 1;
        return { resultado, origem, sequencia: atual.sequencia };
      });
      atual.fila = operacao.then(
        () => {},
        () => {},
      );
      return operacao;
    },
  };
};
