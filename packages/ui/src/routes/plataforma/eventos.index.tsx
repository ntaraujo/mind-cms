import { useId, useState, type FormEvent } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { ChevronRight, LoaderCircle, Plus, X } from "lucide-react";

import {
  modalidadeEventoSchema,
  type EventoAoVivoResumo,
  type JornadaComCursos,
  type ModalidadeEvento,
} from "@mind/contrato";

import {
  CabecalhoTela,
  classeSelecao,
} from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { Badge } from "@/componentes/ui/badge";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { chamar } from "@/contrato/erros";
import { rotuloModalidade, situacaoDoEvento } from "@/lib/eventos";
import { formatarDiaEHora, formatarDuracao } from "@/lib/formato";

export const Route = createFileRoute("/plataforma/eventos/")({
  loader: async ({ context: { cliente } }) => {
    const [agenda, catalogo] = await Promise.all([
      cliente.eventosAoVivo.agenda({}),
      cliente.conteudo.catalogo(),
    ]);
    return { agenda, jornadas: catalogo.jornadas };
  },
  head: () => ({ meta: [{ title: "Eventos · Plataforma · Trilhas" }] }),
  component: TelaEventos,
});

const rotuloSituacao = {
  futuro: "Agendado",
  agora: "Acontecendo",
  encerrado: "Encerrado",
} as const;

function LinhaEvento({
  evento,
  agora,
}: {
  evento: EventoAoVivoResumo;
  agora: Date;
}) {
  const situacao = situacaoDoEvento(evento, agora);
  return (
    <li>
      <Link
        to="/plataforma/eventos/$eventoId"
        params={{ eventoId: evento.id }}
        className="flex items-center gap-4 rounded-cartao bg-card p-5 transition-colors hover:bg-muted"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-sm font-bold text-muted-foreground">
            {formatarDiaEHora(evento.inicio)} ·{" "}
            {formatarDuracao(evento.duracaoMinutos)}
          </p>
          <h3 className="text-lg font-black">{evento.titulo}</h3>
          <p className="text-sm text-muted-foreground">
            {rotuloModalidade[evento.modalidade]} · {evento.local}
          </p>
        </div>
        <Badge variant={situacao === "agora" ? "sucesso" : "outline"}>
          {rotuloSituacao[situacao]}
        </Badge>
        <ChevronRight aria-hidden className="size-5 shrink-0" />
      </Link>
    </li>
  );
}

/** "2026-12-21T19:30" do campo de data e hora local vira instante ISO. */
const instanteDoCampo = (valor: string) => new Date(valor).toISOString();

function NovoEvento({
  jornadas,
  aoFechar,
}: {
  jornadas: readonly JornadaComCursos[];
  aoFechar: () => void;
}) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const id = useId();
  const [titulo, setTitulo] = useState("");
  const [jornadaId, setJornadaId] = useState("");
  const [inicio, setInicio] = useState("");
  const [duracao, setDuracao] = useState("60");
  const [modalidade, setModalidade] = useState<ModalidadeEvento>("online");
  const [local, setLocal] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const jornada = jornadas.find((item) => item.jornada.id === jornadaId);

  const criar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (jornada === undefined) {
      setErro("Escolha a jornada do evento.");
      return;
    }
    if (inicio === "") {
      setErro("Informe o dia e a hora de início.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await chamar(
      cliente.eventosAoVivo.criarEvento({
        titulo: titulo.trim(),
        jornadaId: jornada.jornada.id,
        inicio: instanteDoCampo(inicio),
        duracaoMinutos: Number(duracao),
        modalidade,
        local: local.trim(),
      }),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(`Não conseguimos criar o evento: ${resultado.mensagem}`);
      return;
    }
    await router.navigate({
      to: "/plataforma/eventos/$eventoId",
      params: { eventoId: resultado.valor.id },
    });
  };

  return (
    <Card asChild>
      <section aria-labelledby={`${id}-titulo`}>
        <div className="flex items-center justify-between gap-4">
          <h2 id={`${id}-titulo`} className="text-titulo-3">
            Novo evento
          </h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Fechar o novo evento"
            onClick={aoFechar}
          >
            <X aria-hidden />
          </Button>
        </div>
        <form
          onSubmit={(evento) => void criar(evento)}
          className="grid gap-5 md:grid-cols-2"
          noValidate
        >
          <div className="flex flex-col gap-2 md:col-span-2">
            <Label htmlFor={`${id}-nome`}>Título</Label>
            <Input
              id={`${id}-nome`}
              required
              value={titulo}
              onChange={(evento) => setTitulo(evento.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-jornada`}>Jornada</Label>
            <select
              id={`${id}-jornada`}
              required
              className={classeSelecao}
              value={jornadaId}
              onChange={(evento) => setJornadaId(evento.target.value)}
            >
              <option value="" disabled>
                Escolha
              </option>
              {jornadas.map(({ jornada: item }) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-modalidade`}>Modalidade</Label>
            <select
              id={`${id}-modalidade`}
              className={classeSelecao}
              value={modalidade}
              onChange={(evento) =>
                setModalidade(modalidadeEventoSchema.parse(evento.target.value))
              }
            >
              {modalidadeEventoSchema.options.map((opcao) => (
                <option key={opcao} value={opcao}>
                  {rotuloModalidade[opcao]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-inicio`}>Início</Label>
            <Input
              id={`${id}-inicio`}
              type="datetime-local"
              required
              value={inicio}
              onChange={(evento) => setInicio(evento.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-duracao`}>Duração em minutos</Label>
            <Input
              id={`${id}-duracao`}
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              value={duracao}
              onChange={(evento) => setDuracao(evento.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2 md:col-span-2">
            <Label htmlFor={`${id}-local`}>Local</Label>
            <Input
              id={`${id}-local`}
              required
              placeholder="Auditório, endereço ou sala online"
              value={local}
              onChange={(evento) => setLocal(evento.target.value)}
            />
          </div>
          <p
            role="alert"
            className="min-h-6 text-sm font-bold text-coral-escuro md:col-span-2"
          >
            {erro}
          </p>
          <div className="md:col-span-2">
            <Button type="submit" disabled={enviando}>
              {enviando ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : null}
              {enviando ? "Criando" : "Criar evento"}
            </Button>
          </div>
        </form>
      </section>
    </Card>
  );
}

function TelaEventos() {
  const { agenda, jornadas } = Route.useLoaderData();
  const [criando, setCriando] = useState(false);
  const agora = new Date();
  const abertos = agenda.filter(
    (evento) => situacaoDoEvento(evento, agora) !== "encerrado",
  );
  const encerrados = agenda
    .filter((evento) => situacaoDoEvento(evento, agora) === "encerrado")
    .reverse();

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoTela
        titulo="Eventos"
        acao={
          criando ? null : (
            <Button onClick={() => setCriando(true)}>
              <Plus aria-hidden />
              Novo evento
            </Button>
          )
        }
      >
        Lives e encontros presenciais, com as sessões de cada um e a gravação.
      </CabecalhoTela>

      {criando ? (
        <NovoEvento jornadas={jornadas} aoFechar={() => setCriando(false)} />
      ) : null}

      <section
        className="flex flex-col gap-4"
        aria-labelledby="eventos-abertos"
      >
        <h2 id="eventos-abertos" className="text-titulo-3">
          Agendados e acontecendo
        </h2>
        {abertos.length === 0 ? (
          <EstadoVazio titulo="Nenhum evento agendado">
            Os eventos criados aqui aparecem nesta lista até terminarem.
          </EstadoVazio>
        ) : (
          <ul className="flex flex-col gap-3">
            {abertos.map((evento) => (
              <LinhaEvento key={evento.id} evento={evento} agora={agora} />
            ))}
          </ul>
        )}
      </section>

      {encerrados.length === 0 ? null : (
        <section
          className="flex flex-col gap-4"
          aria-labelledby="eventos-encerrados"
        >
          <h2 id="eventos-encerrados" className="text-titulo-3">
            Encerrados
          </h2>
          <ul className="flex flex-col gap-3">
            {encerrados.map((evento) => (
              <LinhaEvento key={evento.id} evento={evento} agora={agora} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
