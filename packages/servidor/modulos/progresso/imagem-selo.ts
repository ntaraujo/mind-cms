import interForte from "@expo-google-fonts/inter/900Black/Inter_900Black.ttf";
import interMedia from "@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf";
import type { SeloPublico } from "@mind/contrato";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm";

import { LARGURA_IMAGEM_SELO, svgDoSelo } from "./desenho-selo";

// O WebAssembly do resvg sobe uma vez por instância do Worker; se falhar, a
// próxima imagem tenta de novo.
let preparo: Promise<void> | null = null;
const prepararResvg = () => {
  if (preparo === null) {
    preparo = initWasm(resvgWasm).catch((causa: unknown) => {
      preparo = null;
      throw new Error("O resvg não iniciou no Worker", { cause: causa });
    });
  }
  return preparo;
};

/** O PNG da prévia do selo, desenhado com resvg (WebAssembly) e Inter. */
export const pngDoSelo = async (selo: SeloPublico): Promise<Uint8Array> => {
  await prepararResvg();
  const desenho = new Resvg(svgDoSelo(selo), {
    fitTo: { mode: "width", value: LARGURA_IMAGEM_SELO },
    font: {
      fontBuffers: [new Uint8Array(interForte), new Uint8Array(interMedia)],
      defaultFontFamily: "Inter",
      loadSystemFonts: false,
    },
  });
  const imagem = desenho.render();
  const png = imagem.asPng();
  imagem.free();
  desenho.free();
  return png;
};
