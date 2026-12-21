/**
 * Arquivos que o Worker importa como módulo: `.wasm` chega compilado e
 * `.ttf` chega como os bytes do arquivo (regras de módulo do Cloudflare).
 */
declare module "*.wasm" {
  const modulo: WebAssembly.Module;
  export default modulo;
}

declare module "*.ttf" {
  const dados: ArrayBuffer;
  export default dados;
}
