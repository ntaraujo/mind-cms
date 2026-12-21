import { textoSimplesDe } from "./markdown";

export const roteiroDe = (aprender: string): string[] =>
  textoSimplesDe(aprender)
    .split("\n")
    .filter(
      (linha) => linha.trim() !== "" && !/^(?:-|\d+\.|#)/.test(linha.trim()),
    )
    .join(" ")
    .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/)
    .map((frase) => frase.trim())
    .filter((frase) => frase !== "");
