import { choice, test, expect } from "@anomaly/tear/mbt";
import { cloudflare } from "@anomaly/tear-cloudflare";

const worker = cloudflare({
  main: new URL("./qr-worker.ts", import.meta.url),
  bindings: [{ name: "QR", className: "QrSessao" }],
});

export default test({
  id: "qr-sessao-real",
  maxSteps: 2,
  hosts: { worker },
  links: { worker: ["do:QrSessao/*"] },
  choices: () => [choice({ worker: { path: "/emitir" } })],
  reply: (_w, _sent, resultado) => {
    expect(resultado.status, "emissao-reponde").toEqual(200);
    expect(resultado.body.estado, "emissao-aprovada").toEqual("ok");
  },
});
