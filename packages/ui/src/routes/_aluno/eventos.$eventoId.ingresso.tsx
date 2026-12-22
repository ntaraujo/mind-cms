import { useId, useState, type ChangeEvent } from "react";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowLeft, Camera, Check, LoaderCircle, ScanLine } from "lucide-react";
import jsQR from "jsqr";

import {
  codigoQrSchema,
  eventoAoVivoIdSchema,
  type PresencaAoVivo,
  type SessaoAoVivo,
} from "@mind/contrato";

import { QrDesenhado } from "@/componentes/qr";
import { Card } from "@/componentes/ui/card";
import { chamar } from "@/contrato/erros";
import { buttonVariants } from "@/componentes/ui/button";
import { sessaoAcontecendo } from "@/lib/eventos";
import { formatarDiaEHora, formatarHora } from "@/lib/formato";
import { motivoDe, resultadoDe } from "@/lib/operacao-tela";
import { cn } from "@/lib/utils";
import { comPrazo } from "@/lib/prazo";
import { EsqueletoIngresso } from "@/componentes/esqueletos";
import { TelaErro } from "@/componentes/estados";

export const Route = createFileRoute("/_aluno/eventos/$eventoId/ingresso")({
  params: {
    parse: (params) => {
      const eventoId = eventoAoVivoIdSchema.safeParse(params.eventoId);
      if (!eventoId.success) throw notFound();
      return { eventoId: eventoId.data };
    },
    stringify: (params) => ({ eventoId: params.eventoId }),
  },
  loader: async ({ context: { cliente }, params }) => {
    const [detalhe, ingresso] = await Promise.all([
      chamar(
        comPrazo(40_000, "Prazo excedido ao carregar o evento", (signal) =>
          cliente.eventosAoVivo.detalhe(
            { eventoId: params.eventoId },
            { signal },
          ),
        ),
      ),
      chamar(
        comPrazo(40_000, "Prazo excedido ao carregar o ingresso", (signal) =>
          cliente.eventosAoVivo.ingresso(
            { eventoId: params.eventoId },
            { signal },
          ),
        ),
      ),
    ]);
    if (!detalhe.ok && detalhe.codigo === "NAO_ENCONTRADO") throw notFound();
    if (!detalhe.ok) return { ok: false, erro: detalhe.erro } as const;
    // Sem presença confirmada, o Eventos ao vivo responde que não há
    // ingresso; qualquer outra falha é a falha desta tela.
    if (!ingresso.ok && ingresso.codigo !== "NAO_ENCONTRADO") {
      return { ok: false, erro: ingresso.erro } as const;
    }
    return {
      ok: true,
      evento: detalhe.valor,
      ingresso: ingresso.ok ? ingresso.valor : null,
    } as const;
  },
  head: () => ({ meta: [{ title: "Ingresso · Trilhas" }] }),
  pendingComponent: EsqueletoIngresso,
  component: TelaIngresso,
});

type Leitura =
  | { readonly fase: "parada" }
  | { readonly fase: "lendo" }
  | { readonly fase: "registrada"; readonly presenca: PresencaAoVivo }
  | { readonly fase: "falhou"; readonly motivo: string };

type LeituraFoto =
  | { readonly tipo: "lida"; readonly texto: string | null }
  | { readonly tipo: "sem_desenho" };

/** Lê o código de uma foto do QR que está na tela da sala. */
const lerQrDaFoto = async (arquivo: File): Promise<LeituraFoto> => {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const largura = Math.round(bitmap.width * escala);
  const altura = Math.round(bitmap.height * escala);
  const tela = new OffscreenCanvas(largura, altura);
  const contexto = tela.getContext("2d");
  if (contexto === null) {
    bitmap.close();
    return { tipo: "sem_desenho" };
  }
  contexto.drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();
  const pixels = contexto.getImageData(0, 0, largura, altura);
  const achado = jsQR(pixels.data, largura, altura);
  return { tipo: "lida", texto: achado === null ? null : achado.data };
};

/** O leitor de QR da sala: a foto vira presença na sessão presencial. */
function LeitorQrSala({ sessao }: { sessao: SessaoAoVivo }) {
  const { cliente } = Route.useRouteContext();
  const [leitura, setLeitura] = useState<Leitura>({ fase: "parada" });
  const idCampo = useId();

  const aoEscolher = async (evento: ChangeEvent<HTMLInputElement>) => {
    const [arquivo] = evento.target.files === null ? [] : evento.target.files;
    evento.target.value = "";
    if (arquivo === undefined) return;
    setLeitura({ fase: "lendo" });
    const foto = await resultadoDe(() => lerQrDaFoto(arquivo));
    if (!foto.ok) {
      setLeitura({
        fase: "falhou",
        motivo: `Não conseguimos abrir a foto: ${motivoDe(foto.falha)}`,
      });
      return;
    }
    if (foto.valor.tipo === "sem_desenho") {
      setLeitura({
        fase: "falhou",
        motivo: "Não conseguimos abrir a foto: o aparelho não desenha a foto.",
      });
      return;
    }
    const { texto } = foto.valor;
    const codigo = codigoQrSchema.safeParse(texto);
    if (texto === null || !codigo.success) {
      setLeitura({
        fase: "falhou",
        motivo:
          "Não achamos o QR da sala na foto. Enquadre só o QR, com boa luz.",
      });
      return;
    }
    // Toda falha do registro termina a leitura em "falhou" com a causa, em
    // vez de deixar a tela em "lendo" (§2.5).
    const resultado = await chamar(
      comPrazo(40_000, "Prazo excedido ao registrar presença", (signal) =>
        cliente.eventosAoVivo.registrarPresencaQr(
          { sessaoId: sessao.id, codigoQr: codigo.data },
          { signal },
        ),
      ),
    );
    setLeitura(
      resultado.ok
        ? { fase: "registrada", presenca: resultado.valor }
        : { fase: "falhou", motivo: resultado.mensagem },
    );
  };

  return (
    <div className="flex flex-col gap-3 rounded-quadro bg-muted p-4">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-bold text-muted-foreground">
          {sessao.sala} · agora
        </p>
        <h3 className="text-lg font-black">{sessao.titulo}</h3>
      </div>
      {leitura.fase === "registrada" ? (
        <p role="status" className="inline-flex items-center gap-2 font-bold">
          <span className="grid size-8 place-items-center rounded-redondo bg-check">
            <Check aria-hidden className="size-4 text-dark" />
          </span>
          Presença registrada às {formatarHora(leitura.presenca.registradaEm)}.
        </p>
      ) : (
        <label
          htmlFor={idCampo}
          className={cn(
            buttonVariants({ variant: "default" }),
            "w-full cursor-pointer sm:w-fit has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-dark",
            leitura.fase === "lendo" && "pointer-events-none opacity-50",
          )}
        >
          {leitura.fase === "lendo" ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Camera aria-hidden />
          )}
          Fotografar o QR da sala
          {/* Dentro do rótulo, para o foco do teclado aparecer no botão. */}
          <input
            id={idCampo}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(evento) => void aoEscolher(evento)}
          />
        </label>
      )}
      {leitura.fase === "falhou" ? (
        <p role="alert" className="text-sm font-bold text-destructive">
          {leitura.motivo}
        </p>
      ) : null}
    </div>
  );
}

function TelaIngresso() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  const { evento, ingresso } = dados;
  const agora = new Date();
  const salasAgora = evento.sessoes.filter(
    (sessao) => sessao.sala !== null && sessaoAcontecendo(sessao, agora),
  );

  if (ingresso === null) {
    return (
      <div className="flex max-w-xl flex-col gap-4 py-12">
        <p className="rotulo">Ingresso</p>
        <h1 className="text-titulo-2">Você ainda não confirmou presença.</h1>
        <p className="text-muted-foreground">
          Confirme na página do encontro para receber o ingresso.
        </p>
        <Link
          to="/eventos/$eventoId"
          params={{ eventoId: evento.id }}
          className={cn(buttonVariants({ variant: "default" }), "w-fit")}
        >
          Ir para o encontro
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <header className="flex flex-col gap-3">
        <Link
          to="/eventos/$eventoId"
          params={{ eventoId: evento.id }}
          className="inline-flex w-fit items-center gap-2 rounded-pilula py-2 pr-3 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4 shrink-0" />
          <span>
            <span className="sr-only">Voltar para </span>
            {evento.titulo}
          </span>
        </Link>
        <h1 className="text-titulo-2 md:text-titulo-1">Seu ingresso</h1>
      </header>

      <div className="grid gap-6 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        {ingresso.credenciadoEm === null ? (
          <Card className="h-full items-center gap-4 text-center">
            <QrDesenhado
              codigo={ingresso.codigoQr}
              descricao="QR do seu ingresso para a entrada"
              className="aspect-square w-full max-w-72 rounded-quadro"
            />
            <div className="flex flex-col gap-1">
              <p className="font-bold">Mostre este QR na entrada</p>
              <p className="text-sm text-muted-foreground first-letter:uppercase">
                {formatarDiaEHora(evento.inicio)} · {evento.local}
              </p>
            </div>
            <p className="rounded-pilula bg-cinza-50 px-4 py-2 text-sm font-bold">
              Ainda não credenciado
            </p>
          </Card>
        ) : (
          // Com a entrada feita, o que importa é o estado; o QR fica à mão,
          // menor, para o caso de pedirem de novo.
          <Card className="h-full gap-5">
            <div role="status" className="flex items-center gap-3">
              <span className="grid size-12 shrink-0 place-items-center rounded-redondo bg-check">
                <Check aria-hidden className="size-6 text-dark" />
              </span>
              <div className="flex flex-col">
                <p className="text-titulo-3">Entrada registrada</p>
                <p className="text-sm text-muted-foreground">
                  Às {formatarHora(ingresso.credenciadoEm)} · {evento.local}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 rounded-quadro bg-muted p-3">
              <QrDesenhado
                codigo={ingresso.codigoQr}
                descricao="QR do seu ingresso para a entrada"
                className="aspect-square w-24 shrink-0 rounded-quadro"
              />
              <p className="text-sm text-muted-foreground">
                Seu QR de entrada continua aqui, se pedirem de novo.
              </p>
            </div>
          </Card>
        )}

        <Card role="region" className="h-full gap-4" aria-labelledby="presenca">
          <h2
            id="presenca"
            className="inline-flex items-center gap-2 text-titulo-3"
          >
            <ScanLine aria-hidden className="size-6" />
            Presença na sala
          </h2>
          {salasAgora.length === 0 ? (
            <p className="text-muted-foreground">
              Nenhuma sessão presencial está acontecendo agora. O leitor do QR
              da sala aparece aqui no horário de cada sessão.
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                O QR fica na tela da sala e muda a cada poucos minutos. A foto é
                lida neste aparelho e não é enviada.
              </p>
              {salasAgora.map((sessao) => (
                <LeitorQrSala key={sessao.id} sessao={sessao} />
              ))}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
