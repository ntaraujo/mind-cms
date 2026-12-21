import { useRef, useState } from "react";
import { createFileRoute, useBlocker } from "@tanstack/react-router";
import jsQR from "jsqr";

import {
  codigoQrSchema,
  type CodigoQr,
  type Empresa,
  type EventoAoVivoResumo,
  type IngressoAoVivo,
} from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Label } from "@/componentes/ui/label";
import { formatarDiaEHora } from "@/lib/formato";
import { comPrazo } from "@/lib/prazo";
import { executarNaTela } from "@/lib/operacao-tela";

export const Route = createFileRoute("/plataforma/credenciamento")({
  loader: ({ context: { cliente } }) =>
    comPrazo(120_000, "Prazo da lista de empresas excedido", (signal) =>
      cliente.empresas.listar(undefined, { signal }),
    ),
  component: Credenciamento,
});

type Resultado = {
  empresa: string;
  evento: string;
} & (
  { ingresso: IngressoAoVivo; erro: null } | { ingresso: null; erro: Error }
);

/** O código do QR lido na foto, ou o motivo de não ter sido lido. */
type LeituraFoto =
  | { readonly ok: true; readonly codigoQr: CodigoQr }
  | { readonly ok: false; readonly falha: Error };

/** A foto aberta é fechada no fim, tenha a leitura achado o QR ou não. */
const lerFoto = async (arquivo: File): Promise<LeituraFoto> => {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const tela = new OffscreenCanvas(
    Math.round(bitmap.width * escala),
    Math.round(bitmap.height * escala),
  );
  const contexto = tela.getContext("2d");
  if (contexto === null) {
    bitmap.close();
    return {
      ok: false,
      falha: new Error("O aparelho não conseguiu ler a foto"),
    };
  }
  contexto.drawImage(bitmap, 0, 0, tela.width, tela.height);
  bitmap.close();
  const pixels = contexto.getImageData(0, 0, tela.width, tela.height);
  const qr = jsQR(pixels.data, tela.width, tela.height);
  const codigo = codigoQrSchema.safeParse(qr === null ? null : qr.data);
  return codigo.success
    ? { ok: true, codigoQr: codigo.data }
    : {
        ok: false,
        falha: new Error("QR de ingresso não encontrado na foto", {
          cause: codigo.error,
        }),
      };
};

function Credenciamento() {
  const empresas = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [eventos, setEventos] = useState<readonly EventoAoVivoResumo[]>([]);
  const [evento, setEvento] = useState<EventoAoVivoResumo | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Error | null>(null);
  const [resultados, setResultados] = useState<readonly Resultado[]>([]);
  const emOperacao = useRef(false);
  useBlocker({
    shouldBlockFn: () => ocupado,
    enableBeforeUnload: ocupado,
  });

  async function escolherEmpresa(escolhida: Empresa) {
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    await executarNaTela(
      async () => {
        const agenda = await comPrazo(
          120_000,
          "Prazo da agenda excedido",
          (signal) =>
            cliente.eventosAoVivo.agenda(
              { empresaId: escolhida.id },
              { signal },
            ),
        );
        setEmpresa(escolhida);
        setEventos(agenda);
        setEvento(null);
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        emOperacao.current = false;
        setOcupado(false);
      },
    );
  }

  async function credenciar(
    arquivo: File,
    alvoEmpresa: Empresa,
    alvoEvento: EventoAoVivoResumo,
  ) {
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    const registrarFalha = (falha: Error) =>
      setResultados((atuais) => [
        {
          empresa: alvoEmpresa.nome,
          evento: alvoEvento.titulo,
          ingresso: null,
          erro: falha,
        },
        ...atuais,
      ]);
    await executarNaTela(
      async () => {
        const foto = await comPrazo(
          30_000,
          "Prazo de leitura da foto excedido",
          () => lerFoto(arquivo),
        );
        if (!foto.ok) {
          registrarFalha(foto.falha);
          return;
        }
        const { codigoQr } = foto;
        const ingresso = await comPrazo(
          120_000,
          "O navegador não recebeu resposta do credenciamento no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.eventosAoVivo.credenciar(
              { empresaId: alvoEmpresa.id, eventoId: alvoEvento.id, codigoQr },
              { signal },
            ),
        );
        setResultados((atuais) => [
          {
            empresa: alvoEmpresa.nome,
            evento: alvoEvento.titulo,
            ingresso,
            erro: null,
          },
          ...atuais,
        ]);
      },
      registrarFalha,
      () => {
        emOperacao.current = false;
        setOcupado(false);
      },
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-titulo-2">Credenciamento</h1>
      <Card className="gap-4">
        <Label htmlFor="empresa-credenciamento">Empresa</Label>
        <select
          id="empresa-credenciamento"
          value={empresa === null ? "" : empresa.id}
          disabled={ocupado}
          onChange={(e) => {
            const escolhida = empresas.find(
              (item) => item.id === e.target.value,
            );
            if (escolhida !== undefined) void escolherEmpresa(escolhida);
          }}
        >
          <option value="">Escolha a empresa</option>
          {empresas.map((item) => (
            <option key={item.id} value={item.id}>
              {item.nome}
            </option>
          ))}
        </select>
        <Label htmlFor="evento-credenciamento">Evento</Label>
        <select
          id="evento-credenciamento"
          value={evento === null ? "" : evento.id}
          disabled={ocupado || empresa === null}
          onChange={(e) => {
            const escolhido = eventos.find(
              (item) => item.id === e.target.value,
            );
            if (escolhido !== undefined) setEvento(escolhido);
          }}
        >
          <option value="">Escolha o evento</option>
          {eventos.map((item) => (
            <option key={item.id} value={item.id}>
              {item.titulo} · {formatarDiaEHora(item.inicio)}
            </option>
          ))}
        </select>
        <Label htmlFor="foto-ingresso">Foto do QR do ingresso</Label>
        <input
          id="foto-ingresso"
          type="file"
          accept="image/*"
          capture="environment"
          disabled={ocupado || empresa === null || evento === null}
          onChange={(e) => {
            const arquivos = e.currentTarget.files;
            const arquivo = arquivos === null ? null : arquivos.item(0);
            e.currentTarget.value = "";
            if (arquivo && empresa && evento)
              void credenciar(arquivo, empresa, evento);
          }}
        />
        {ocupado ? <p role="status">Aguarde a conclusão da operação.</p> : null}
        {erro === null ? null : <p role="alert">{erro.message}</p>}
      </Card>
      <section aria-live="polite" className="flex flex-col gap-3">
        <h2 className="text-titulo-3">Leituras</h2>
        {resultados.map((resultado, indice) => (
          <Card key={indice}>
            <p className="font-bold">
              {resultado.empresa} · {resultado.evento}
            </p>
            <p>
              {resultado.erro === null
                ? resultado.ingresso.credenciadoEm === null
                  ? "O servidor não registrou a entrada."
                  : `Entrada registrada em ${formatarDiaEHora(resultado.ingresso.credenciadoEm)}`
                : resultado.erro.message}
            </p>
          </Card>
        ))}
      </section>
      <Button asChild variant="outline">
        <a href="/sala">QR da sala</a>
      </Button>
    </section>
  );
}
