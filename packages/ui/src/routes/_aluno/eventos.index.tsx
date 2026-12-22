import { Link, createFileRoute } from "@tanstack/react-router";
import { CalendarDays, MapPin } from "lucide-react";

import type { EventoAoVivoResumo, Jornada } from "@mind/contrato";

import { EstadoVazio, TelaErro } from "@/componentes/estados";
import { EtiquetaJornada } from "@/componentes/pilar";
import { Badge } from "@/componentes/ui/badge";
import { Card } from "@/componentes/ui/card";
import { rotuloModalidade, situacaoDoEvento } from "@/lib/eventos";
import { ehHoje, formatarDiaEHora, formatarDuracao } from "@/lib/formato";
import { EsqueletoEventos } from "@/componentes/esqueletos";
import { executar } from "@/lib/chamada";
import { resultadoDe } from "@/lib/operacao-tela";
import { CarregarMais, TAMANHO_PAGINA, usePaginas } from "@/lib/paginacao";
import { comPrazo } from "@/lib/prazo";

export const Route = createFileRoute("/_aluno/eventos/")({
  loader: async ({ context: { cliente } }) => {
    const leitura = await resultadoDe(() => comPrazo(
      40_000,
      "Prazo excedido ao carregar os eventos",
      (signal) =>
        Promise.all([
          cliente.eventosAoVivo.agenda({}, { signal }),
          cliente.eventosAoVivo.encerrados(
            { limite: TAMANHO_PAGINA, cursor: null },
            { signal },
          ),
          cliente.conteudo.catalogo(undefined, { signal }),
        ]),
    ));
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    const [agenda, encerrados, catalogo] = leitura.valor;
    return {
      ok: true,
      agenda,
      encerrados,
      jornadas: catalogo.jornadas.map((item) => item.jornada),
    } as const;
  },
  head: () => ({ meta: [{ title: "Encontros · Trilhas" }] }),
  pendingComponent: EsqueletoEventos,
  component: TelaAgenda,
});

function CartaoEncontro({
  evento,
  jornada,
  agora,
}: {
  evento: EventoAoVivoResumo;
  jornada: Jornada | undefined;
  agora: Date;
}) {
  const situacao = situacaoDoEvento(evento, agora);
  return (
    <Card asChild className="gap-3 p-5 transition-colors hover:bg-light">
      <Link to="/eventos/$eventoId" params={{ eventoId: evento.id }}>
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
          ) : situacao === "futuro" && ehHoje(evento.inicio) ? (
            <Badge variant="aviso">Hoje</Badge>
          ) : situacao === "encerrado" ? (
            <Badge variant="outline">Encerrado</Badge>
          ) : null}
        </div>
        <h3 className="text-titulo-3">{evento.titulo}</h3>
        <p className="flex flex-col gap-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 first-letter:uppercase">
            <CalendarDays aria-hidden className="size-4" />
            {formatarDiaEHora(evento.inicio)} ·{" "}
            {formatarDuracao(evento.duracaoMinutos)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin aria-hidden className="size-4" />
            {evento.local}
          </span>
        </p>
      </Link>
    </Card>
  );
}

function TelaAgenda() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <Agenda {...dados} />;
}

function Agenda({
  agenda,
  encerrados,
  jornadas,
}: Extract<(typeof Route)["types"]["loaderData"], { ok: true }>) {
  const { cliente } = Route.useRouteContext();
  // A agenda traz o que ainda não terminou; os que já passaram vêm em páginas.
  const passados = usePaginas(encerrados, (cursor) =>
    executar((signal) =>
      cliente.eventosAoVivo.encerrados(
        { limite: TAMANHO_PAGINA, cursor },
        { signal },
      ),
    ),
  );
  const agora = new Date();
  const jornadaDe = (evento: EventoAoVivoResumo) =>
    jornadas.find((jornada) => jornada.id === evento.jornadaId);
  // Algo pode terminar entre a leitura e agora: ele sai de "Próximos".
  const proximos = agenda.filter(
    (evento) => situacaoDoEvento(evento, agora) !== "encerrado",
  );

  return (
    <div className="flex flex-col gap-10 pt-4 md:pt-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-titulo-2 md:text-titulo-1">Encontros</h1>
        <p className="leitura text-corpo text-muted-foreground">
          Lives e sessões presenciais ligadas às jornadas da sua empresa.
        </p>
      </header>
      <section className="flex flex-col gap-4" aria-labelledby="proximos">
        <h2 id="proximos" className="text-titulo-3">
          Próximos
        </h2>
        {proximos.length === 0 ? (
          <EstadoVazio titulo="Nenhum encontro marcado">
            Quando a sua empresa marcar uma live ou sessão presencial, ela
            aparece aqui e no sino de avisos.
          </EstadoVazio>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {proximos.map((evento) => (
              <li key={evento.id} className="flex *:flex-1">
                <CartaoEncontro
                  evento={evento}
                  jornada={jornadaDe(evento)}
                  agora={agora}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
      {passados.itens.length === 0 ? null : (
        <section className="flex flex-col gap-4" aria-labelledby="passados">
          <h2 id="passados" className="text-titulo-3">
            Já aconteceram
          </h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {passados.itens.map((evento) => (
              <li key={evento.id} className="flex *:flex-1">
                <CartaoEncontro
                  evento={evento}
                  jornada={jornadaDe(evento)}
                  agora={agora}
                />
              </li>
            ))}
          </ul>
          <CarregarMais {...passados} />
        </section>
      )}
    </div>
  );
}
