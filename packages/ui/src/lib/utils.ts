import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * O tailwind-merge precisa conhecer os tokens do tema; sem isso ele trata
 * `text-titulo-3` como cor e descarta o tamanho ao juntar com `text-cinza-300`.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        { text: ["titulo-1", "titulo-2", "titulo-3", "corpo", "numero"] },
      ],
      rounded: [{ rounded: ["quadro", "cartao", "pilula", "redondo"] }],
      shadow: [{ shadow: ["flutuante"] }],
    },
  },
});

export const cn = (...classes: ClassValue[]) => twMerge(clsx(classes));
