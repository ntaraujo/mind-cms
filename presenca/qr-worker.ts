import { QrSessao } from "../../mind-cms/packages/servidor/modulos/eventos-ao-vivo/qr-sala.ts";

export { QrSessao };

const inicioMs = Date.parse("2026-01-01T00:00:00.000Z");
const janela = {
  empresaId: "empresa",
  sessaoId: "sessao",
  inicioMs,
  fimMs: inicioMs + 600_000,
};

export default {
  async fetch(request: Request, env: { QR: DurableObjectNamespace<QrSessao> }) {
    const stub = env.QR.getByName("sessao");
    const url = new URL(request.url);
    if (url.pathname === "/emitir") {
      return Response.json(await stub.emitir(janela));
    }
    const body = await request.json();
    return Response.json(
      await stub.aceitar(janela, body.usuarioId, body.codigoQr),
    );
  },
};
