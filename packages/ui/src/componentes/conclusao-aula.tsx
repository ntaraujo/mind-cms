import { createContext, useContext, useState, type ReactNode } from "react";
import type { AulaId, Certificado } from "@mind/contrato";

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

const ContextoConclusao = createContext<{
  estados: ReadonlyMap<AulaId, EstadoConclusao>;
  atualizar: (
    id: AulaId,
    alterar: (atual: EstadoConclusao) => EstadoConclusao,
  ) => void;
} | null>(null);

export function ProvedorConclusaoAula({ children }: { children: ReactNode }) {
  const [estados, setEstados] = useState(new Map<AulaId, EstadoConclusao>());
  const atualizar = (
    id: AulaId,
    alterar: (atual: EstadoConclusao) => EstadoConclusao,
  ) => {
    setEstados((anteriores) => {
      const proximos = new Map(anteriores);
      const anterior = anteriores.get(id);
      proximos.set(
        id,
        alterar(anterior === undefined ? estadoInicial : anterior),
      );
      return proximos;
    });
  };
  return (
    <ContextoConclusao value={{ estados, atualizar }}>
      {children}
    </ContextoConclusao>
  );
}

export function useConclusaoAula(id: AulaId) {
  const contexto = useContext(ContextoConclusao);
  if (contexto === null) throw new Error("Provedor de conclusão ausente");
  const salvo = contexto.estados.get(id);
  return {
    estado: salvo === undefined ? estadoInicial : salvo,
    atualizar: contexto.atualizar,
  };
}
