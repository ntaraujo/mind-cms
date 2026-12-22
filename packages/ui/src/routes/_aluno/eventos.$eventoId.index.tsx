import { useState } from "react";
import {
  Link,
  createFileRoute,
  notFound,
  useRouter,
} from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  DoorOpen,
  LoaderCircle,
  MapPin,
  Ticket,
  Video,
} from "lucide-react";

import { eventoAoVivoIdSchema, type SessaoAoVivo } from "@mind/contrato";

import { EtiquetaJornada } from "@/componentes/pilar";
import { Badge } from "@/componentes/ui/badge";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { chamar } from "@/contrato/erros";
import {
  baixarConvite,
  convitePorSessao,
  rotuloModalidade,
  sessaoAcontecendo,
  situacaoDoEvento,
} from "@/lib/eventos";
import { formatarDiaEHora, formatarDuracao } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { comPrazo } from "@/lib/prazo";
import { EsqueletoEvento } from "@/componentes/esqueletos";
import { TelaErro } from "@/componentes/estados";

export const Route = createFileRoute("/_aluno/eventos/$eventoId/")({
  params: {
    parse: (params) => {
      const eventoId = eventoAoVivoIdSchema.safeParse(params.eventoId);
      if (!eventoId.success) throw notFound();
      return { eventoId: eventoId.data };
    },
    stringify: (params) => ({ eventoId: params.eventoId }),
  },
  loader: async ({ context: { cliente }, params }) => {
    const detalhe = await chamar(
      comPrazo(40_000, "Prazo excedido ao carregar o evento", (signal) =>
        cliente.eventosAoVivo.detalhe(
          { eventoId: params.eventoId },
          { signal },
        ),
      ),
    );
    if (!detalhe.ok && detalhe.codigo === "NAO_ENCONTRADO") throw notFound();
    if (!detalhe.ok) return { ok: false, erro: detalhe.erro } as const;
    const [ingresso, catalogo] = await Promise.all([
      chamar(
        comPrazo(40_000, "Prazo excedido ao carregar o ingresso", (signal) =>
          cliente.eventosAoVivo.ingresso(
            { eventoId: params.eventoId },
            { signal },
          ),
        ),
      ),
      chamar(
        comPrazo(40_000, "Prazo excedido ao carregar o catálogo", (signal) =>
          cliente.conteudo.catalogo(undefined, { signal }),
        ),
      ),
    ]);
    if (!ingresso.ok && ingresso.codigo !== "NAO_ENCONTRADO") {
      return { ok: false, erro: ingresso.erro } as const;
    }
    if (!catalogo.ok) return { ok: false, erro: catalogo.erro } as const;
    return {
      ok: true,
      evento: detalhe.valor,
      // Sem presença confirmada, o Eventos ao vivo responde que não há ingresso.
      ingresso: ingresso.ok ? ingresso.valor : null,
      jornada: catalogo.valor.jornadas
        .map((item) => item.jornada)
        .find((jornada) => jornada.id === detalhe.valor.jornadaId),
    } as const;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData === undefined || !loaderData.ok
            ? "Encontro · Trilhas"
            : `${loaderData.evento.titulo} · Trilhas`,
      },
    ],
  }),
  pendingComponent: EsqueletoEvento,
  component: TelaEvento,
});

const hora = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
});

function TelaEvento() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <EventoCarregado dados={dados} />;
}

function EventoCarregado({
  dados: { evento, ingresso, jornada },
}: {
  dados: Extract<(typeof Route)["types"]["loaderData"], { ok: true }>;
}) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [entrando, setEntrando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const agora = new Date();
  const situacao = situacaoDoEvento(evento, agora);
  // A nota do fim fala só do que vale para as sessões deste encontro.
  const temOnline = evento.sessoes.some(
    (sessao) => sessao.modalidade !== "presencial",
  );
  const temPresencial = evento.sessoes.some(
    (sessao) => sessao.modalidade !== "online",
  );

  const confirmar = async () => {
    setConfirmando(true);
    setErro(null);
    const resultado = await chamar(
      comPrazo(40_000, "Prazo excedido ao confirmar presença", (signal) =>
        cliente.eventosAoVivo.inscrever({ eventoId: evento.id }, { signal }),
      ),
    );
    setConfirmando(false);
    if (!resultado.ok) {
      setErro(`Não conseguimos confirmar: ${resultado.mensagem}`);
      return;
    }
    await router.navigate({
      to: "/eventos/$eventoId/ingresso",
      params: { eventoId: evento.id },
    });
  };

  const entrarNaSala = async (sessao: SessaoAoVivo) => {
    setEntrando(sessao.id);
    setErro(null);
    // A janela abre antes da resposta para o navegador não bloquear o pop-up.
    const janela = window.open("about:blank", "_blank");
    const resultado = await chamar(
      comPrazo(40_000, "Prazo excedido ao entrar na sessão", (signal) =>
        cliente.eventosAoVivo.abrirLink({ sessaoId: sessao.id }, { signal }),
      ),
    );
    setEntrando(null);
    if (!resultado.ok) {
      if (janela !== null) janela.close();
      setErro(`Não conseguimos abrir a sala: ${resultado.mensagem}`);
      return;
    }
    if (janela === null) {
      window.location.assign(resultado.valor.link);
      return;
    }
    janela.opener = null;
    janela.location.assign(resultado.valor.link);
  };

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <header className="flex flex-col gap-3">
        <Link
          to="/eventos"
          className="inline-flex w-fit items-center gap-2 rounded-pilula py-2 pr-3 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4 shrink-0" />
          <span>
            <span className="sr-only">Voltar para </span>
            Encontros
          </span>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {jornada === undefined ? null : (
            <EtiquetaJornada
              pilar={jornada.pilar}
              nome={jornada.nome}
              tema={jornada.tema}
            />
          )}
          <Badge variant="outline">{rotuloModalidade[evento.modalidade]}</Badge>
          {situacao === "agora" ? (
            <Badge variant="aviso">Acontecendo agora</Badge>
          ) : null}
          {situacao === "encerrado" ? (
            <Badge variant="outline">Encerrado</Badge>
          ) : null}
        </div>
        <h1 className="text-titulo-2 md:text-titulo-1">{evento.titulo}</h1>
        <p className="flex flex-col gap-1 text-muted-foreground md:flex-row md:gap-6">
          <span className="inline-flex items-center gap-2 first-letter:uppercase">
            <CalendarDays aria-hidden className="size-5" />
            {formatarDiaEHora(evento.inicio)} ·{" "}
            {formatarDuracao(evento.duracaoMinutos)}
          </span>
          <span className="inline-flex items-center gap-2">
            <MapPin aria-hidden className="size-5" />
            {evento.local}
          </span>
        </p>
      </header>

      <Card className="gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <p className="font-bold">
            {ingresso !== null
              ? "Presença confirmada. O ingresso está pronto."
              : situacao === "encerrado"
                ? "Este encontro já terminou."
                : "Confirme presença para receber o ingresso e os lembretes."}
          </p>
          {erro === null ? null : (
            <p role="alert" className="text-sm font-bold text-destructive">
              {erro}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {ingresso !== null ? (
            <Link
              to="/eventos/$eventoId/ingresso"
              params={{ eventoId: evento.id }}
              className={buttonVariants({ variant: "default" })}
            >
              <Ticket aria-hidden />
              Ver ingresso
            </Link>
          ) : situacao === "encerrado" ? null : (
            <Button onClick={() => void confirmar()} disabled={confirmando}>
              {confirmando ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : (
                <CalendarCheck aria-hidden />
              )}
              Confirmar presença
            </Button>
          )}
          {situacao === "encerrado" ? null : (
            <Button
              variant="outline"
              title="Adicionar à agenda"
              className="max-sm:w-12 max-sm:px-0"
              onClick={() =>
                baixarConvite(
                  evento.id,
                  convitePorSessao(evento, evento.sessoes),
                )
              }
            >
              <CalendarPlus aria-hidden />
              <span className="sr-only sm:not-sr-only">Adicionar à agenda</span>
            </Button>
          )}
        </div>
      </Card>

      <section className="flex flex-col gap-4" aria-labelledby="sessoes">
        <h2 id="sessoes" className="text-titulo-3">
          {evento.sessoes.length === 1 ? "Sessão" : "Sessões"}
        </h2>
        <ol className="flex flex-col gap-3">
          {evento.sessoes.map((sessao) => {
            const temSala = sessao.modalidade !== "presencial";
            const terminou = Date.parse(sessao.fim) <= agora.getTime();
            const atual = sessaoAcontecendo(sessao, agora);
            return (
              <li key={sessao.id}>
                <Card
                  aria-current={atual ? "time" : undefined}
                  className={cn(
                    "gap-3 md:flex-row md:items-center md:justify-between",
                    atual && "outline-2 outline-dark",
                  )}
                >
                  <div className="flex flex-col gap-1">
                    {atual ? (
                      <Badge variant="aviso" className="mb-1">
                        Agora
                      </Badge>
                    ) : null}
                    <p className="text-sm font-bold text-muted-foreground">
                      {hora.format(new Date(sessao.inicio))} às{" "}
                      {hora.format(new Date(sessao.fim))} ·{" "}
                      {rotuloModalidade[sessao.modalidade]}
                    </p>
                    <h3 className="text-lg font-black">{sessao.titulo}</h3>
                    <p className="inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      {sessao.sala === null ? null : (
                        <span className="inline-flex items-center gap-1.5">
                          <DoorOpen aria-hidden className="size-4" />
                          {sessao.sala}
                        </span>
                      )}
                      {temSala ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Video aria-hidden className="size-4" />
                          Sala online da plataforma
                        </span>
                      ) : null}
                    </p>
                  </div>
                  {temSala && !terminou ? (
                    <Button
                      variant="outline"
                      className="max-md:self-start"
                      onClick={() => void entrarNaSala(sessao)}
                      disabled={entrando !== null}
                    >
                      {entrando === sessao.id ? (
                        <LoaderCircle aria-hidden className="animate-spin" />
                      ) : (
                        <Video aria-hidden />
                      )}
                      Entrar na sala online
                    </Button>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ol>
        <p className="text-sm text-muted-foreground">
          {temOnline
            ? "A sala online abre 15 minutos antes; ao entrar por aqui, a presença conta sozinha."
            : null}
          {temOnline && temPresencial ? " " : null}
          {temPresencial
            ? temOnline
              ? "Presencialmente, a presença é registrada pelo QR da sala, na tela do ingresso."
              : "A presença é registrada pelo QR da sala, na tela do ingresso."
            : null}
        </p>
      </section>
    </div>
  );
}
