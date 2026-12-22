import { useSyncExternalStore } from "react";
import type { AulaId, Certificado, TitularProgresso } from "@mind/contrato";

import type { FalhaAvancoVideo } from "./video";
import type { criarFilaProgressoVideo } from "@/lib/progresso-video";

export type EstadoConclusao = {
  concluindo: boolean;
  confirmada: boolean;
  erro: Error | null;
  certificados: readonly Certificado[];
  falhasAvanco: readonly FalhaAvancoVideo[];
  projecoes: ReadonlyMap<
    string,
    Awaited<ReturnType<ReturnType<typeof criarFilaProgressoVideo>["ler"]>>
  >;
};

const estadoInicial: EstadoConclusao = {
  concluindo: false,
  confirmada: false,
  erro: null,
  certificados: [],
  falhasAvanco: [],
  projecoes: new Map(),
};

/**
 * O estado de conclusão de cada aula, por titular, guardado fora da tela
 * para sobreviver à troca de aula. Vive no contexto do roteador, como a
 * fila do progresso do vídeo, então toda tela que o lê o recebe pelo tipo.
 */
export const criarConclusoesAula = () => {
  let estados: ReadonlyMap<string, EstadoConclusao> = new Map();
  const ouvintes = new Set<() => void>();
  const chaveDe = (titular: TitularProgresso, aulaId: AulaId) =>
    JSON.stringify([titular.empresaId, titular.usuarioId, aulaId]);
  return {
    chaveDe,
    estados: () => estados,
    assinar: (ouvinte: () => void) => {
      ouvintes.add(ouvinte);
      return () => {
        ouvintes.delete(ouvinte);
      };
    },
    atualizar: (
      titular: TitularProgresso,
      aulaId: AulaId,
      alterar: (atual: EstadoConclusao) => EstadoConclusao,
    ) => {
      const chave = chaveDe(titular, aulaId);
      const anterior = estados.get(chave);
      const proximos = new Map(estados);
      proximos.set(
        chave,
        alterar(anterior === undefined ? estadoInicial : anterior),
      );
      estados = proximos;
      ouvintes.forEach((ouvinte) => ouvinte());
    },
  };
};

export type ConclusoesAula = ReturnType<typeof criarConclusoesAula>;

/** O estado de uma aula do titular; a aula ainda não tocada começa do início. */
export function useConclusaoAula(
  conclusoes: ConclusoesAula,
  titular: TitularProgresso,
) {
  const estados = useSyncExternalStore(
    conclusoes.assinar,
    conclusoes.estados,
    conclusoes.estados,
  );
  return {
    estadoDe: (id: AulaId) => {
      const salvo = estados.get(conclusoes.chaveDe(titular, id));
      return salvo === undefined ? estadoInicial : salvo;
    },
    atualizar: (
      aulaId: AulaId,
      alterar: (atual: EstadoConclusao) => EstadoConclusao,
    ) => conclusoes.atualizar(titular, aulaId, alterar),
  };
}
