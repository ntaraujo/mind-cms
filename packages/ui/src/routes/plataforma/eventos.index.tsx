import { useState, type FormEvent } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  CalendarPlus,
  ChevronRight,
  Clock,
  History,
  LoaderCircle,
  MapPin,
  Plus,
  ScanLine,
} from "lucide-react";

import type {
  Empresa,
  EmpresaId,
  EventoAoVivoResumo,
  Jornada,
  JornadaId,
  ModalidadeEvento,
} from "@mind/contrato";

import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import { EstadoVazio } from "@/componentes/estados";
import { Campo } from "@/componentes/plataforma/campo";
import { AvisoFalha, FalhaDaTela } from "@/componentes/plataforma/estados";
import {
  BlocoData,
  ChipJornada,
  EscolhaEmpresa,
  EscolhaModalidade,
  EsqueletoEventosPlataforma,
  SeletorJornada,
  SeloModalidade,
  instanteDosCampos,
  intervaloDeHoras,
  lerBuscaEmpresa,
  ordenarJornadas,
} from "@/componentes/plataforma/eventos";
import { Badge } from "@/componentes/ui/badge";
import { Button } from "@/componentes/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/componentes/ui/dialog";
import { Input } from "@/componentes/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/componentes/ui/toggle-group";
import { executar, motivoDaFalha, type Resultado } from "@/lib/chamada";
import { fimDoEvento, situacaoDoEvento } from "@/lib/eventos";
import {
  formatarDataCurta,
  formatarDuracao,
  formatarHora,
} from "@/lib/formato";
import type { Pagina } from "@/lib/paginacao";
import { cn } from "@/lib/utils";

/** Quantos encerrados cada página traz. */
const TAMANHO_ENCERRADOS = 6;

type Alvo =
  | { readonly tipo: "sem_empresa" }
  | { readonly tipo: "nao_encontrada"; readonly pedida: EmpresaId }
  | {
      readonly tipo: "empresa";
      readonly empresa: Empresa;
      readonly agenda: readonly EventoAoVivoResumo[];
      /**
       * O contrato lista encerrados só da empresa em que a conta atua; para
       * as outras empresas não há lista (`null`).
       */
      readonly encerrados: Resultado<Pagina<EventoAoVivoResumo>> | null;
    };

export interface Leitura {
  readonly empresas: readonly Empresa[];
  readonly jornadas: readonly Jornada[];
  readonly empresaDaConta: EmpresaId;
  readonly alvo: Alvo;
}

export const Route = createFileRoute("/plataforma/eventos/")({
  validateSearch: lerBuscaEmpresa,
  loaderDeps: ({ search }) => ({
    empresa: search.empresa === undefined ? null : search.empresa,
  }),
  loader: async ({
    context: { cliente },
    deps,
  }): Promise<Resultado<Leitura>> => {
    const [sessao, empresas, jornadas] = await Promise.all([
      executar((signal) =>
        cliente.identidade.sessaoAtual(undefined, { signal }),
      ),
      executar((signal) => cliente.empresas.listar(undefined, { signal })),
      executar((signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
    ]);
    if (!sessao.ok) return sessao;
    if (!empresas.ok) return empresas;
    if (!jornadas.ok) return jornadas;
    const base = {
      empresas: empresas.valor,
      jornadas: ordenarJornadas(jornadas.valor),
      empresaDaConta: sessao.valor.empresaId,
    };
    // Sem empresa no endereço, a tela abre na empresa em que a conta atua.
    const pedida =
      deps.empresa === null ? sessao.valor.empresaId : deps.empresa;
    const empresa = empresas.valor.find((item) => item.id === pedida);
    if (empresa === undefined)
      return {
        ok: true,
        valor: {
          ...base,
          alvo:
            deps.empresa === null
              ? { tipo: "sem_empresa" }
              : { tipo: "nao_encontrada", pedida: deps.empresa },
        },
      };
    const [agenda, encerrados] = await Promise.all([
      executar((signal) =>
        cliente.eventosAoVivo.agenda({ empresaId: empresa.id }, { signal }),
      ),
      empresa.id === sessao.valor.empresaId
        ? executar((signal) =>
            cliente.eventosAoVivo.encerrados(
              { limite: TAMANHO_ENCERRADOS, cursor: null },
              { signal },
            ),
          )
        : Promise.resolve(null),
    ]);
    if (!agenda.ok) return agenda;
    return {
      ok: true,
      valor: {
        ...base,
        alvo: { tipo: "empresa", empresa, agenda: agenda.valor, encerrados },
      },
    };
  },
  head: () => ({ meta: [{ title: "Eventos ao vivo · Plataforma" }] }),
  pendingComponent: EsqueletoEventosPlataforma,
  component: TelaEventos,
});

function TelaEventos() {
  const leitura = Route.useLoaderData();
  if (!leitura.ok)
    return <FalhaDaTela titulo="a agenda de eventos" falha={leitura} />;
  return <Eventos {...leitura.valor} />;
}

const mesEAno = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
});

/** Os próximos em blocos por mês, na ordem da agenda. */
const porMes = (eventos: readonly EventoAoVivoResumo[]) => {
  const grupos: {
    chave: string;
    titulo: string;
    eventos: EventoAoVivoResumo[];
  }[] = [];
  for (const evento of eventos) {
    const data = new Date(evento.inicio);
    const chave = `${data.getFullYear()}-${data.getMonth()}`;
    const ultimo = grupos.at(-1);
    if (ultimo !== undefined && ultimo.chave === chave) {
      ultimo.eventos.push(evento);
      continue;
    }
    const titulo = mesEAno.format(data);
    grupos.push({
      chave,
      titulo: titulo.charAt(0).toUpperCase() + titulo.slice(1),
      eventos: [evento],
    });
  }
  return grupos;
};

const SEMANA_MS = 7 * 24 * 60 * 60_000;

function Eventos({ empresas, jornadas, empresaDaConta, alvo }: Leitura) {
  const navegar = useNavigate({ from: Route.fullPath });
  const [criando, setCriando] = useState(false);
  const empresaAtual = alvo.tipo === "empresa" ? alvo.empresa : null;
  const nomeDaConta = empresas.find((item) => item.id === empresaDaConta);

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoPainel
        titulo="Eventos ao vivo"
        descricao="Lives e encontros presenciais de cada empresa, com as sessões, as gravações e a entrada no dia."
        acoes={
          empresaAtual === null ? undefined : (
            <Button onClick={() => setCriando(true)}>
              <Plus aria-hidden />
              <span className="hidden sm:inline">Novo evento</span>
              <span className="sm:hidden">Novo</span>
            </Button>
          )
        }
      />

      <section
        aria-label="Empresa"
        className="flex flex-col gap-4 rounded-cartao bg-card p-5 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex flex-col gap-2">
          <p className="text-xs font-bold tracking-[.04em] text-muted-foreground uppercase">
            Empresa
          </p>
          {empresas.length === 0 ? (
            <p className="font-bold">Nenhuma empresa cadastrada.</p>
          ) : (
            <EscolhaEmpresa
              empresas={empresas}
              atual={empresaAtual === null ? null : empresaAtual.id}
              aoEscolher={(empresa) => void navegar({ search: { empresa } })}
            />
          )}
        </div>
        {empresaAtual === null ? null : (
          <Button variant="outline" size="sm" asChild>
            <Link
              to="/plataforma/credenciamento"
              search={{ empresa: empresaAtual.id }}
            >
              <ScanLine aria-hidden />
              Credenciar na entrada
            </Link>
          </Button>
        )}
      </section>

      {alvo.tipo === "sem_empresa" ? (
        <EstadoVazio titulo="Escolha uma empresa" nivel="h2">
          {empresas.length === 0
            ? "Os eventos são de cada empresa cliente. Cadastre uma empresa para marcar o primeiro evento."
            : "Os eventos são de cada empresa cliente. Escolha uma acima para ver a agenda dela."}
        </EstadoVazio>
      ) : alvo.tipo === "nao_encontrada" ? (
        <EstadoVazio titulo="Esta empresa não está mais cadastrada" nivel="h2">
          O endereço aponta para uma empresa que não aparece na lista. Escolha
          outra acima.
        </EstadoVazio>
      ) : (
        <Agenda
          empresa={alvo.empresa}
          agenda={alvo.agenda}
          encerrados={alvo.encerrados}
          jornadas={jornadas}
          nomeDaConta={nomeDaConta === undefined ? null : nomeDaConta.nome}
          aoCriar={() => setCriando(true)}
        />
      )}

      {empresaAtual === null ? null : (
        <NovoEvento
          key={empresaAtual.id}
          aberto={criando}
          aoFechar={() => setCriando(false)}
          empresa={empresaAtual}
          jornadas={jornadas}
        />
      )}
    </div>
  );
}

function Agenda({
  empresa,
  agenda,
  encerrados,
  jornadas,
  nomeDaConta,
  aoCriar,
}: {
  empresa: Empresa;
  agenda: readonly EventoAoVivoResumo[];
  encerrados: Resultado<Pagina<EventoAoVivoResumo>> | null;
  jornadas: readonly Jornada[];
  nomeDaConta: string | null;
  aoCriar: () => void;
}) {
  // A agenda do servidor traz o que não terminou; o relógio daqui só separa
  // o que já começou do que vem pela frente.
  const agora = new Date();
  const acontecendo = agenda.filter(
    (evento) => situacaoDoEvento(evento, agora) === "agora",
  );
  const proximos = agenda.filter(
    (evento) => situacaoDoEvento(evento, agora) === "futuro",
  );
  const nestaSemana = proximos.filter(
    (evento) => Date.parse(evento.inicio) - agora.getTime() < SEMANA_MS,
  ).length;
  const jornadaDe = (id: JornadaId) =>
    jornadas.find((jornada) => jornada.id === id);

  return (
    <>
      <section aria-label="Resumo" className="grid gap-3 sm:grid-cols-3">
        <Numero
          valor={acontecendo.length}
          rotulo="acontecendo agora"
          destaque={acontecendo.length > 0}
        />
        <Numero valor={nestaSemana} rotulo="nos próximos 7 dias" />
        <Numero
          valor={proximos.length}
          rotulo={
            proximos.length === 1 ? "marcado ao todo" : "marcados ao todo"
          }
        />
      </section>

      {acontecendo.length === 0 && proximos.length === 0 ? (
        <EstadoVazio
          titulo={`Nada marcado para ${empresa.nome}`}
          nivel="h2"
          acao={
            <Button onClick={aoCriar}>
              <CalendarPlus aria-hidden />
              Marcar um evento
            </Button>
          }
        >
          Um evento reúne uma ou mais sessões: uma live, uma oficina presencial
          ou um encontro híbrido. Os alunos da empresa veem a agenda no app.
        </EstadoVazio>
      ) : null}

      {acontecendo.length === 0 ? null : (
        <section
          aria-labelledby="eventos-agora"
          className="flex flex-col gap-3"
        >
          <h2 id="eventos-agora" className="text-titulo-3">
            Acontecendo agora
          </h2>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
            {acontecendo.map((evento) => (
              <li key={evento.id} className="flex *:min-w-0 *:flex-1">
                <CartaoEvento
                  evento={evento}
                  jornada={jornadaDe(evento.jornadaId)}
                  empresa={empresa.id}
                  momento="agora"
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {proximos.length === 0 ? null : (
        <section
          aria-labelledby="eventos-proximos"
          className="flex flex-col gap-5"
        >
          <h2 id="eventos-proximos" className="text-titulo-3">
            Próximos
          </h2>
          {porMes(proximos).map((grupo) => (
            <div key={grupo.chave} className="flex flex-col gap-3">
              <h3 className="text-sm font-bold text-muted-foreground">
                {grupo.titulo}
              </h3>
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
                {grupo.eventos.map((evento) => (
                  <li key={evento.id} className="flex *:min-w-0 *:flex-1">
                    <CartaoEvento
                      evento={evento}
                      jornada={jornadaDe(evento.jornadaId)}
                      empresa={empresa.id}
                      momento="futuro"
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      <Encerrados
        key={empresa.id}
        empresa={empresa}
        primeira={encerrados}
        jornadaDe={jornadaDe}
        nomeDaConta={nomeDaConta}
      />
    </>
  );
}

function Numero({
  valor,
  rotulo,
  destaque = false,
}: {
  valor: number;
  rotulo: string;
  destaque?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline gap-3 rounded-cartao bg-card px-6 py-5",
        destaque && "bg-amarelo",
      )}
    >
      <span className="text-numero font-black">{valor}</span>
      <span className="font-bold text-muted-foreground">{rotulo}</span>
    </div>
  );
}

function CartaoEvento({
  evento,
  jornada,
  empresa,
  momento,
}: {
  evento: EventoAoVivoResumo;
  jornada: Jornada | undefined;
  empresa: EmpresaId;
  momento: "agora" | "futuro" | "encerrado";
}) {
  const escuro = momento === "agora";
  const fim = fimDoEvento(evento).toISOString();
  return (
    <Link
      to="/plataforma/eventos/$eventoId"
      params={{ eventoId: evento.id }}
      search={{ empresa }}
      className={cn(
        "group flex gap-4 rounded-cartao p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5",
        escuro ? "bg-dark text-light hover:bg-cinza-300" : "bg-card",
        momento === "encerrado" && "hover:bg-light",
      )}
    >
      <BlocoData
        iso={evento.inicio}
        pilar={
          momento === "encerrado" || jornada === undefined
            ? null
            : jornada.pilar
        }
        escuro={escuro}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex flex-wrap items-center gap-2">
          {escuro ? (
            <Badge className="bg-verde text-dark">
              <span aria-hidden className="size-2 rounded-redondo bg-dark" />
              Ao vivo
            </Badge>
          ) : null}
          {jornada === undefined ? null : (
            <ChipJornada jornada={jornada} escuro={escuro} />
          )}
          <SeloModalidade modalidade={evento.modalidade} escuro={escuro} />
        </span>
        <span className="text-lg leading-tight font-black tracking-[-0.02em] text-balance">
          {evento.titulo}
        </span>
        <span
          className={cn(
            "flex flex-col gap-1 text-sm sm:flex-row sm:flex-wrap sm:gap-x-4",
            escuro ? "text-cinza-100" : "text-muted-foreground",
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            <Clock aria-hidden className="size-4 shrink-0" />
            {escuro
              ? `Termina às ${formatarHora(fim)}`
              : intervaloDeHoras(evento.inicio, fim)}{" "}
            · {formatarDuracao(evento.duracaoMinutos)}
          </span>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <MapPin aria-hidden className="size-4 shrink-0" />
            <span className="truncate">{evento.local}</span>
          </span>
        </span>
      </span>
      <ChevronRight
        aria-hidden
        className="hidden size-5 shrink-0 self-center opacity-60 transition-transform group-hover:translate-x-1 sm:block"
      />
    </Link>
  );
}

function Encerrados({
  empresa,
  primeira,
  jornadaDe,
  nomeDaConta,
}: {
  empresa: Empresa;
  primeira: Resultado<Pagina<EventoAoVivoResumo>> | null;
  jornadaDe: (id: JornadaId) => Jornada | undefined;
  nomeDaConta: string | null;
}) {
  const { cliente } = Route.useRouteContext();
  const [extras, setExtras] = useState<readonly EventoAoVivoResumo[]>([]);
  const [cursor, setCursor] = useState(
    primeira !== null && primeira.ok ? primeira.valor.proximoCursor : null,
  );
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  if (primeira === null)
    return (
      <section
        aria-labelledby="eventos-encerrados"
        className="flex flex-col gap-3"
      >
        <h2 id="eventos-encerrados" className="text-titulo-3">
          Encerrados
        </h2>
        <p className="flex items-start gap-3 rounded-cartao bg-card p-5 text-sm text-muted-foreground">
          <History aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            O histórico de encerrados mostra só a empresa em que a sua conta
            atua
            {nomeDaConta === null ? "" : ` (${nomeDaConta})`}. Os eventos de{" "}
            {empresa.nome} saem desta lista quando terminam.
          </span>
        </p>
      </section>
    );

  const carregarMais = async () => {
    if (cursor === null || carregando) return;
    setCarregando(true);
    setErro(null);
    const pagina = await executar((signal) =>
      cliente.eventosAoVivo.encerrados(
        { limite: TAMANHO_ENCERRADOS, cursor },
        { signal },
      ),
    );
    setCarregando(false);
    if (!pagina.ok) {
      setErro(motivoDaFalha("carregar mais encerrados", pagina));
      return;
    }
    setExtras((atuais) => [...atuais, ...pagina.valor.itens]);
    setCursor(pagina.valor.proximoCursor);
  };

  return (
    <section
      aria-labelledby="eventos-encerrados"
      className="flex flex-col gap-3"
    >
      <h2 id="eventos-encerrados" className="text-titulo-3">
        Encerrados
      </h2>
      {!primeira.ok ? (
        <AvisoFalha>
          {motivoDaFalha("ler os eventos encerrados", primeira)}
        </AvisoFalha>
      ) : primeira.valor.itens.length === 0 ? (
        <p className="rounded-cartao bg-card p-5 text-sm text-muted-foreground">
          Nenhum evento de {empresa.nome} terminou ainda. Quando terminar, ele
          fica aqui para você anexar a gravação.
        </p>
      ) : (
        <>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
            {[...primeira.valor.itens, ...extras].map((evento) => (
              <li key={evento.id} className="flex *:min-w-0 *:flex-1">
                <CartaoEvento
                  evento={evento}
                  jornada={jornadaDe(evento.jornadaId)}
                  empresa={empresa.id}
                  momento="encerrado"
                />
              </li>
            ))}
          </ul>
          {erro === null ? null : <AvisoFalha>{erro}</AvisoFalha>}
          {cursor === null ? null : (
            <div>
              <Button
                variant="outline"
                disabled={carregando}
                onClick={() => void carregarMais()}
              >
                {carregando ? (
                  <LoaderCircle aria-hidden className="animate-spin" />
                ) : null}
                {carregando ? "Carregando" : "Ver mais encerrados"}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

const duracoesComuns: readonly {
  readonly minutos: number;
  readonly rotulo: string;
}[] = [
  { minutos: 30, rotulo: "30 min" },
  { minutos: 60, rotulo: "1 h" },
  { minutos: 90, rotulo: "1 h 30" },
  { minutos: 120, rotulo: "2 h" },
  { minutos: 240, rotulo: "4 h" },
  { minutos: 480, rotulo: "Dia todo" },
];

const exemploDeLocal: Readonly<Record<ModalidadeEvento, string>> = {
  online: "Sala online da plataforma",
  presencial: "Auditório da sede, Rua Exemplo, 100",
  hibrido: "Auditório da sede e sala online",
};

function NovoEvento({
  aberto,
  aoFechar,
  empresa,
  jornadas,
}: {
  aberto: boolean;
  aoFechar: () => void;
  empresa: Empresa;
  jornadas: readonly Jornada[];
}) {
  const { cliente } = Route.useRouteContext();
  const navegar = useNavigate();
  const [titulo, setTitulo] = useState("");
  const [jornadaId, setJornadaId] = useState<JornadaId | null>(null);
  const [data, setData] = useState("");
  const [hora, setHora] = useState("19:00");
  const [duracao, setDuracao] = useState("60");
  const [modalidade, setModalidade] = useState<ModalidadeEvento>("online");
  const [local, setLocal] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const inicio = instanteDosCampos(data, hora);
  const minutos = Number(duracao);
  const duracaoValida = Number.isInteger(minutos) && minutos > 0;
  const fim =
    inicio === null || !duracaoValida
      ? null
      : new Date(Date.parse(inicio) + minutos * 60_000).toISOString();
  const jaPassou = inicio !== null && Date.parse(inicio) < Date.now();

  async function criar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    if (titulo.trim() === "") {
      setErro("Dê um título ao evento.");
      return;
    }
    if (jornadaId === null) {
      setErro("Escolha a jornada do evento.");
      return;
    }
    if (inicio === null) {
      setErro("Informe o dia e a hora de início.");
      return;
    }
    if (!duracaoValida) {
      setErro("A duração é um número inteiro de minutos, maior que zero.");
      return;
    }
    if (local.trim() === "") {
      setErro("Diga onde o evento acontece.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await executar((signal) =>
      cliente.eventosAoVivo.criarEvento(
        {
          empresaId: empresa.id,
          jornadaId,
          titulo: titulo.trim(),
          inicio,
          duracaoMinutos: minutos,
          modalidade,
          local: local.trim(),
        },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("criar o evento", resultado));
      return;
    }
    await navegar({
      to: "/plataforma/eventos/$eventoId",
      params: { eventoId: resultado.valor.id },
      search: { empresa: empresa.id },
    });
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(abrir) => {
        if (!abrir && !enviando) aoFechar();
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto md:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Novo evento para {empresa.nome}</DialogTitle>
          <DialogDescription>
            Depois de criar, você adiciona as sessões: cada uma com horário,
            sala ou link e a aula ligada.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-6"
          onSubmit={(evento) => void criar(evento)}
        >
          <fieldset className="flex flex-col gap-5" disabled={enviando}>
            <Campo id="evento-titulo" rotulo="Título">
              <Input
                id="evento-titulo"
                required
                placeholder="Live: conversas difíceis na prática"
                value={titulo}
                onChange={(evento) => setTitulo(evento.target.value)}
              />
            </Campo>

            <div className="flex flex-col gap-2">
              <p className="text-sm font-bold" id="evento-jornada-rotulo">
                Jornada
              </p>
              <div role="radiogroup" aria-labelledby="evento-jornada-rotulo">
                <SeletorJornada
                  nome="evento-jornada"
                  jornadas={jornadas}
                  valor={jornadaId}
                  aoEscolher={setJornadaId}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Campo id="evento-data" rotulo="Dia">
                <Input
                  id="evento-data"
                  type="date"
                  required
                  value={data}
                  onChange={(evento) => setData(evento.target.value)}
                />
              </Campo>
              <Campo id="evento-hora" rotulo="Começa às">
                <Input
                  id="evento-hora"
                  type="time"
                  required
                  step={300}
                  value={hora}
                  onChange={(evento) => setHora(evento.target.value)}
                />
              </Campo>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-sm font-bold" id="evento-duracao-rotulo">
                Duração
              </p>
              <ToggleGroup
                type="single"
                aria-labelledby="evento-duracao-rotulo"
                value={
                  duracoesComuns.some(
                    (item) => String(item.minutos) === duracao,
                  )
                    ? duracao
                    : ""
                }
                onValueChange={(valor) => {
                  if (valor !== "") setDuracao(valor);
                }}
                variant="outline"
                size="sm"
                spacing={2}
                className="flex-wrap justify-start"
              >
                {duracoesComuns.map((item) => (
                  <ToggleGroupItem
                    key={item.minutos}
                    value={String(item.minutos)}
                  >
                    {item.rotulo}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <div className="flex items-center gap-3">
                <Input
                  id="evento-duracao"
                  aria-label="Duração em minutos"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  required
                  value={duracao}
                  onChange={(evento) => setDuracao(evento.target.value)}
                  className="max-w-32"
                />
                <span className="text-sm text-muted-foreground">minutos</span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-sm font-bold">Modalidade</p>
              <EscolhaModalidade
                rotulo="Modalidade"
                valor={modalidade}
                aoEscolher={setModalidade}
              />
            </div>

            <Campo
              id="evento-local"
              rotulo="Local"
              dica="O que o aluno lê na agenda. A sala e o link de cada sessão vêm depois."
            >
              <Input
                id="evento-local"
                required
                aria-describedby="evento-local-dica"
                placeholder={exemploDeLocal[modalidade]}
                value={local}
                onChange={(evento) => setLocal(evento.target.value)}
              />
            </Campo>
          </fieldset>

          {inicio === null || fim === null ? null : (
            <p
              className={cn(
                "flex items-start gap-3 rounded-quadro px-4 py-3 text-sm font-bold",
                jaPassou ? "bg-amarelo" : "bg-muted",
              )}
            >
              <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                {formatarDataCurta(inicio)}, {intervaloDeHoras(inicio, fim)}
                {jaPassou
                  ? ". Esse horário já passou: o evento vai direto para os encerrados."
                  : "."}
              </span>
            </p>
          )}

          {erro === null ? null : <AvisoFalha>{erro}</AvisoFalha>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={enviando}
              onClick={aoFechar}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {enviando ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : null}
              {enviando ? "Criando" : "Criar e adicionar sessões"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
