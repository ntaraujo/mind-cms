import { useSyncExternalStore } from "react";

/** O mesmo corte do `md:` do Tailwind: a partir daqui é layout de computador. */
const COMPUTADOR = "(min-width: 48rem)";

const assinar = (avisar: () => void) => {
  const consulta = window.matchMedia(COMPUTADOR);
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
};

/**
 * Diz se a tela está no layout de computador e acompanha a troca (girar o
 * tablet, redimensionar a janela) pelo evento da própria consulta.
 */
export const useNoComputador = (): boolean =>
  useSyncExternalStore(
    assinar,
    () => window.matchMedia(COMPUTADOR).matches,
    () => false,
  );
