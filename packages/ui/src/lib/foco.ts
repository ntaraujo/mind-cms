import { flushSync } from "react-dom";

// Depois de um envio que deixa o próprio botão desativado (nada mais a salvar,
// ou já publicado), o foco cairia no fim da página. Mostra a situação já
// renderizada e leva o foco até ela, mas só se o foco ainda está no botão.
export function focarSituacao(
  botao: HTMLElement,
  situacao: HTMLElement | null,
  mostrar: () => void,
) {
  const tinhaFoco = document.activeElement === botao;
  flushSync(mostrar);
  if (tinhaFoco) situacao?.focus();
}
