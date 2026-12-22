import { createContext } from "react";
import type {
  AulaId,
  ClienteContrato,
  TitularProgresso,
  TrechoAssistido,
} from "@mind/contrato";

import { comPrazo } from "./prazo";

const prazoMs = 120_000;

const criarSaidaVideo = (encerrar: () => void) => {
  const players = new Set<() => void>();
  const envios = new Set<Promise<boolean>>();
  const ouvintes = new Set<() => void>();
  let aviso: string | null = null;
  const avisar = (mensagem: string | null) => {
    aviso = mensagem;
    ouvintes.forEach((ouvinte) => ouvinte());
  };
  let saindo = false;
  return {
    encerrar,
    avisar,
    aviso: () => aviso,
    assinar: (ouvinte: () => void) => {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
    saindo: () => saindo,
    associar: (pausar: () => void) => {
      players.add(pausar);
      if (saindo) pausar();
      return () => players.delete(pausar);
    },
    acompanhar: (envio: Promise<boolean>) => {
      envios.add(envio);
      return envio.finally(() => envios.delete(envio));
    },
    preparar: async () => {
      saindo = true;
      avisar(null);
      for (const pausar of players) pausar();
      const resultados = await Promise.allSettled(envios);
      for (const resultado of resultados) {
        if (resultado.status === "rejected") throw resultado.reason;
      }
    },
    liberar: () => {
      saindo = false;
    },
  };
};

export const SaidaVideo = createContext<ReturnType<
  typeof criarSaidaVideo
> | null>(null);

export const criarFilaProgressoVideo = () => {
  const origem = crypto.randomUUID();
  const saidas = new Map<string, ReturnType<typeof criarSaidaVideo>>();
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
    saida: (titular: TitularProgresso) => {
      const chave = JSON.stringify([titular.empresaId, titular.usuarioId]);
      const existente = saidas.get(chave);
      if (existente !== undefined) return existente;
      const criada = criarSaidaVideo(() => saidas.delete(chave));
      saidas.set(chave, criada);
      return criada;
    },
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
      const anterior = atual.fila;
      const operacao = comPrazo(
        prazoMs,
        "Prazo esgotado ao registrar o avanço",
        async (signal) => {
          await anterior;
          const trechosPreparados = await trechos;
          signal.throwIfAborted();
          return cliente.progresso.registrarAvancoVideo(
            { aulaId, titular, posicaoSegundos, trechos: trechosPreparados },
            { signal },
          );
        },
      ).then((resultado) => {
        atual.sequencia += 1;
        return { resultado, origem, sequencia: atual.sequencia };
      });
      atual.fila = Promise.allSettled([anterior, operacao]).then(() => {});
      return operacao;
    },
  };
};
