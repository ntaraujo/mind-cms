import { useId } from "react";

import type { Empresa, EmpresaId } from "@mind/contrato";

import { classeSelecao } from "@/componentes/estrutura-plataforma";
import { Label } from "@/componentes/ui/label";

/** Escolhe a empresa em que a tela age; a escolha vai para o endereço. */
export function SeletorEmpresa({
  empresas,
  atual,
  aoEscolher,
}: {
  empresas: readonly Empresa[];
  atual: EmpresaId | null;
  aoEscolher: (empresa: EmpresaId) => void;
}) {
  const id = useId();
  return (
    <div className="flex max-w-md flex-col gap-2">
      <Label htmlFor={id}>Empresa</Label>
      <select
        id={id}
        className={classeSelecao}
        value={atual === null ? "" : atual}
        onChange={(campo) => {
          const escolhida = empresas.find(
            (empresa) => empresa.id === campo.target.value,
          );
          if (escolhida !== undefined) aoEscolher(escolhida.id);
        }}
      >
        <option value="" disabled>
          Escolha a empresa
        </option>
        {empresas.map((empresa) => (
          <option key={empresa.id} value={empresa.id}>
            {empresa.nome}
          </option>
        ))}
      </select>
    </div>
  );
}
