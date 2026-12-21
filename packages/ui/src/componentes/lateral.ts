/**
 * Na lateral do computador os nomes ficam apagados enquanto ela está
 * recolhida e aparecem quando ela abre: ao passar o mouse, ao chegar nela
 * pelo teclado ou enquanto um menu aberto dela estiver na tela. Em tela
 * larga ela já fica aberta (`data-aberta`). Os nomes continuam lidos pelo
 * leitor de tela nos dois estados.
 */
export const rotuloDaLateral =
  "whitespace-nowrap opacity-0 transition-opacity duration-200 ease-mind group-hover/lateral:opacity-100 group-has-[:focus-visible]/lateral:opacity-100 group-has-[[data-state=open]]/lateral:opacity-100 xl:group-data-[aberta=true]/lateral:opacity-100";

/** Um destino da lateral: ícone na faixa recolhida, nome ao abrir. */
export const itemDaLateral =
  "flex w-full items-center gap-3 rounded-pilula px-[18px] font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";
