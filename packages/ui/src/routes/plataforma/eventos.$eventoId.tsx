import { useId, useRef, useState, type DragEvent, type FormEvent } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { safe } from "@orpc/client";
import {
  ArrowLeft,
  BookOpen,
  Check,
  CircleX,
  Clock,
  DoorOpen,
  Link2,
  LoaderCircle,
  MapPin,
  Plus,
  QrCode,
  RotateCw,
  ScanLine,
  Upload,
} from "lucide-react";

import {
  eventoAoVivoIdSchema,
  sessaoNoPacote,
  type AulaId,
  type CriarSessaoAoVivo,
  type CursoId,
  type Empresa,
  type EmpresaId,
  type EventoAoVivoResumo,
  type Jornada,
  type JornadaId,
  type ModalidadeEvento,
  type SessaoAoVivo,
} from "@mind/contrato";

import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import { EstadoVazio } from "@/componentes/estados";
import { corDoPilar } from "@/componentes/pilar";
import { Campo } from "@/componentes/plataforma/campo";
import { AvisoFalha, FalhaDaTela } from "@/componentes/plataforma/estados";
import {
  BlocoData,
  ChipJornada,
  EscolhaModalidade,
  EsqueletoEventosPlataforma,
  SeletorJornada,
  SeloModalidade,
  camposDoInstante,
  cursosPublicados,
  instanteDosCampos,
  intervaloDeHoras,
  lerAulasDoCurso,
  lerBuscaEmpresa,
  ordenarJornadas,
  type AulaDaSessao,
  type CursoDaSessao,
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/componentes/ui/select";
import { lerTodasAsJornadas, lerTodosOsCursos } from "@/lib/conteudo-paginado";
import { executar, motivoDaFalha, type Resultado } from "@/lib/chamada";
import { sessaoDaPlataforma } from "@/lib/sessao-plataforma";
import { fimDoEvento, situacaoDoEvento } from "@/lib/eventos";
import {
  formatarDiaEHora,
  formatarDuracao,
  formatarHora,
  plural,
} from "@/lib/formato";
import { comPrazo, PrazoVencido } from "@/lib/prazo";
import { cn } from "@/lib/utils";

/** As aulas publicadas de um curso ligado a alguma sessão, ou a falha. */
interface AulasDoCurso {
  readonly cursoId: CursoId;
  readonly aulas: Resultado<readonly AulaDaSessao[]>;
}

export interface Leitura {
  readonly evento: EventoAoVivoResumo & {
    readonly sessoes: readonly SessaoAoVivo[];
  };
  readonly empresa: Empresa;
  readonly empresaDaConta: EmpresaId;
  readonly jornadas: readonly Jornada[];
  readonly cursos: readonly CursoDaSessao[];
  readonly aulasDosCursos: readonly AulasDoCurso[];
}

export const Route = createFileRoute("/plataforma/eventos/$eventoId")({
  validateSearch: lerBuscaEmpresa,
  loaderDeps: ({ search }) => ({
    empresa: search.empresa === undefined ? null : search.empresa,
  }),
  loader: async ({
    context: { cliente, acesso },
    params,
    deps,
  }): Promise<Resultado<Leitura>> => {
    const eventoId = eventoAoVivoIdSchema.safeParse(params.eventoId);
    if (!eventoId.success)
      return {
        ok: false,
        codigo: "NAO_ENCONTRADO",
        mensagem: "O endereço não aponta para um evento.",
      };
    // A guarda da área já conferiu a sessão nesta navegação.
    const sessao = sessaoDaPlataforma(acesso);
    const [empresas, jornadas, cursos] = await Promise.all([
      executar((signal) => cliente.empresas.listar(undefined, { signal })),
      lerTodasAsJornadas(cliente),
      lerTodosOsCursos(cliente),
    ]);
    if (!sessao.ok) return sessao;
    if (!empresas.ok) return empresas;
    if (!jornadas.ok) return jornadas;
    if (!cursos.ok) return cursos;
    // Sem empresa no endereço, vale a empresa em que a conta atua.
    const empresaId =
      deps.empresa === null ? sessao.valor.empresaId : deps.empresa;
    const empresa = empresas.valor.find((item) => item.id === empresaId);
    if (empresa === undefined)
      return {
        ok: false,
        codigo: "NAO_ENCONTRADO",
        mensagem: "A empresa do endereço não está cadastrada.",
      };
    const detalhe = await executar((signal) =>
      cliente.eventosAoVivo.detalhe(
        { eventoId: eventoId.data, empresaId: empresa.id },
        { signal },
      ),
    );
    if (!detalhe.ok) return detalhe;
    // O nome da aula de cada sessão vem do Conteúdo, um curso por vez. Se um
    // curso falhar, falha só o nome daquela aula, com a causa.
    const cursosDasSessoes = [
      ...new Set(detalhe.valor.sessoes.map((item) => item.cursoId)),
    ];
    const aulasDosCursos = await Promise.all(
      cursosDasSessoes.map(async (cursoId) => ({
        cursoId,
        aulas: await lerAulasDoCurso(cliente, cursoId),
      })),
    );
    return {
      ok: true,
      valor: {
        evento: detalhe.valor,
        empresa,
        empresaDaConta: sessao.valor.empresaId,
        jornadas: ordenarJornadas(jornadas.valor),
        cursos: cursosPublicados(cursos.valor),
        aulasDosCursos,
      },
    };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData !== undefined && loaderData.ok
            ? `${loaderData.valor.evento.titulo} · Plataforma`
            : "Evento · Plataforma",
      },
    ],
  }),
  pendingComponent: EsqueletoEventosPlataforma,
  component: TelaEvento,
});

function TelaEvento() {
  const leitura = Route.useLoaderData();
  const { empresa } = Route.useSearch();
  if (!leitura.ok && leitura.codigo === "NAO_ENCONTRADO")
    return (
      <div className="flex flex-col gap-6 py-6">
        <VoltarParaEventos
          empresa={empresa === undefined ? null : empresa}
          nome={null}
        />
        <EstadoVazio titulo="Este evento não foi encontrado" nivel="h2">
          Ele pode ser de outra empresa, ou o endereço está incompleto. Volte à
          agenda e abra o evento por lá.
        </EstadoVazio>
      </div>
    );
  if (!leitura.ok) return <FalhaDaTela titulo="o evento" falha={leitura} />;
  return <Evento {...leitura.valor} />;
}

function VoltarParaEventos({
  empresa,
  nome,
}: {
  empresa: string | null;
  nome: string | null;
}) {
  return (
    <Link
      to="/plataforma/eventos"
      search={empresa === null ? {} : { empresa }}
      className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-bold underline-offset-4 hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      {nome === null ? "Eventos" : `Eventos de ${nome}`}
    </Link>
  );
}

const rotuloSituacao: Readonly<
  Record<ReturnType<typeof situacaoDoEvento>, string>
> = {
  agora: "Acontecendo agora",
  futuro: "Agendado",
  encerrado: "Encerrado",
};

const diaPorExtenso = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** As sessões em ordem, agrupadas por dia, para a linha do tempo. */
const porDia = (sessoes: readonly SessaoAoVivo[]) => {
  const ordenadas = [...sessoes].sort(
    (a, b) => Date.parse(a.inicio) - Date.parse(b.inicio),
  );
  const dias: { chave: string; titulo: string; sessoes: SessaoAoVivo[] }[] = [];
  for (const sessao of ordenadas) {
    const data = new Date(sessao.inicio);
    const chave = data.toDateString();
    const ultimo = dias.at(-1);
    if (ultimo !== undefined && ultimo.chave === chave) {
      ultimo.sessoes.push(sessao);
      continue;
    }
    dias.push({ chave, titulo: diaPorExtenso.format(data), sessoes: [sessao] });
  }
  return dias;
};

function Evento({
  evento,
  empresa,
  empresaDaConta,
  jornadas,
  cursos,
  aulasDosCursos,
}: Leitura) {
  const router = useRouter();
  const [criando, setCriando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const agora = new Date();
  const fim = fimDoEvento(evento).toISOString();
  const situacao = situacaoDoEvento(evento, agora);
  const jornada = jornadas.find((item) => item.id === evento.jornadaId);
  const dias = porDia(evento.sessoes);
  const realizadas = evento.sessoes.filter(
    (sessao) => Date.parse(sessao.fim) <= agora.getTime(),
  );
  const comGravacao = evento.sessoes.filter(
    (sessao) => sessao.gravacaoId !== null,
  ).length;
  const comSala = evento.sessoes.filter((sessao) => sessao.sala !== null);

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoPainel
        acima={<VoltarParaEventos empresa={empresa.id} nome={empresa.nome} />}
        titulo={evento.titulo}
        acoes={
          <Button onClick={() => setCriando(true)}>
            <Plus aria-hidden />
            <span className="hidden sm:inline">Nova sessão</span>
            <span className="sm:hidden">Sessão</span>
          </Button>
        }
      />

      <section
        aria-label="Sobre o evento"
        className="flex flex-col gap-5 rounded-cartao bg-card p-5 sm:flex-row sm:items-center md:p-6"
      >
        <BlocoData
          iso={evento.inicio}
          pilar={jornada === undefined ? null : jornada.pilar}
          className="w-24 py-4"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={situacao === "agora" ? "sucesso" : "outline"}>
              {rotuloSituacao[situacao]}
            </Badge>
            {jornada === undefined ? null : <ChipJornada jornada={jornada} />}
            <SeloModalidade modalidade={evento.modalidade} />
          </div>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <dt className="sr-only">Quando</dt>
              <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />
              <dd className="first-letter:uppercase">
                {formatarDiaEHora(evento.inicio)} até {formatarHora(fim)} ·{" "}
                {formatarDuracao(evento.duracaoMinutos)}
              </dd>
            </div>
            <div className="flex items-start gap-2">
              <dt className="sr-only">Local</dt>
              <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
              <dd>{evento.local}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section aria-label="Resumo" className="grid gap-3 sm:grid-cols-3">
        <Numero
          valor={evento.sessoes.length}
          rotulo={evento.sessoes.length === 1 ? "sessão" : "sessões"}
        />
        <Numero
          valor={comGravacao}
          rotulo={
            realizadas.length === 0
              ? "gravações: nenhuma sessão terminou ainda"
              : `com gravação, de ${plural(realizadas.length, "sessão realizada", "sessões realizadas")}`
          }
          destaque={realizadas.some((sessao) => sessao.gravacaoId === null)}
        />
        <Numero valor={comSala.length} rotulo="com sala e QR de presença" />
      </section>

      {aviso === null ? null : (
        <p
          role="status"
          className="flex items-center gap-3 rounded-quadro bg-check-16 px-4 py-3 text-sm font-bold"
        >
          <Check aria-hidden className="size-4 shrink-0" />
          {aviso}
        </p>
      )}

      <section aria-labelledby="programacao" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="programacao" className="text-titulo-3">
            Programação
          </h2>
          {evento.sessoes.length === 0 ? null : (
            <Button variant="outline" size="sm" asChild>
              <Link
                to="/plataforma/credenciamento"
                search={{ empresa: empresa.id, evento: evento.id }}
              >
                <ScanLine aria-hidden />
                Credenciar
              </Link>
            </Button>
          )}
        </div>
        {dias.length === 0 ? (
          <EstadoVazio
            titulo="Este evento ainda não tem sessões"
            acao={
              <Button onClick={() => setCriando(true)}>
                <Plus aria-hidden />
                Adicionar a primeira sessão
              </Button>
            }
          >
            Cada sessão tem horário, sala ou link (ou os dois) e uma aula
            ligada. É ela que o aluno vê na agenda e onde a presença conta.
          </EstadoVazio>
        ) : (
          <ol className="flex flex-col gap-6">
            {dias.map((dia) => (
              <li key={dia.chave} className="flex flex-col gap-3">
                {dias.length > 1 || !mesmoDia(dia.sessoes, evento.inicio) ? (
                  <h3 className="text-sm font-bold text-muted-foreground first-letter:uppercase">
                    {dia.titulo}
                  </h3>
                ) : null}
                <ol className="flex flex-col">
                  {dia.sessoes.map((sessao, indice) => (
                    <ItemSessao
                      key={sessao.id}
                      sessao={sessao}
                      ultima={indice === dia.sessoes.length - 1}
                      agora={agora}
                      jornada={jornadas.find(
                        (item) => item.id === sessao.jornadaId,
                      )}
                      curso={cursos.find((item) => item.id === sessao.cursoId)}
                      aulas={aulasDosCursos.find(
                        (item) => item.cursoId === sessao.cursoId,
                      )}
                      empresa={empresa}
                      contaAtuaNaEmpresa={empresa.id === empresaDaConta}
                    />
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        )}
      </section>

      <NovaSessao
        key={criando ? "aberta" : "fechada"}
        aberto={criando}
        aoFechar={() => setCriando(false)}
        aoCriar={(criada) => {
          setCriando(false);
          setAviso(`Sessão “${criada.titulo}” adicionada à programação.`);
          void router.invalidate();
        }}
        evento={evento}
        empresa={empresa}
        jornadas={jornadas}
        cursos={cursos}
      />
    </div>
  );
}

const mesmoDia = (sessoes: readonly SessaoAoVivo[], inicioEvento: string) =>
  sessoes.every(
    (sessao) =>
      new Date(sessao.inicio).toDateString() ===
      new Date(inicioEvento).toDateString(),
  );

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

const momentoDaSessao = (sessao: SessaoAoVivo, agora: Date) => {
  if (Date.parse(sessao.fim) <= agora.getTime()) return "encerrada";
  return Date.parse(sessao.inicio) <= agora.getTime() ? "agora" : "futura";
};

function ItemSessao({
  sessao,
  ultima,
  agora,
  jornada,
  curso,
  aulas,
  empresa,
  contaAtuaNaEmpresa,
}: {
  sessao: SessaoAoVivo;
  ultima: boolean;
  agora: Date;
  jornada: Jornada | undefined;
  curso: CursoDaSessao | undefined;
  aulas: AulasDoCurso | undefined;
  empresa: Empresa;
  contaAtuaNaEmpresa: boolean;
}) {
  const momento = momentoDaSessao(sessao, agora);
  const aula =
    aulas === undefined || !aulas.aulas.ok
      ? undefined
      : aulas.aulas.valor.find((item) => item.id === sessao.aulaId);
  const tituloDaAula =
    aulas !== undefined && !aulas.aulas.ok
      ? "não conseguimos ler o nome da aula"
      : aula === undefined
        ? "aula que não está mais publicada"
        : aula.titulo;
  return (
    <li className="grid grid-cols-1 sm:grid-cols-[4.5rem_1fr] sm:gap-4">
      <div className="hidden flex-col items-end pt-5 text-right sm:flex">
        <span className="font-black">{formatarHora(sessao.inicio)}</span>
        <span className="text-sm text-muted-foreground">
          {formatarHora(sessao.fim)}
        </span>
      </div>
      <div className="relative pb-4 pl-7">
        <span
          aria-hidden
          className={cn(
            "absolute top-0 left-[5px] w-0.5 bg-cinza-100",
            ultima ? "h-7" : "bottom-0",
          )}
        />
        <span
          aria-hidden
          className={cn(
            "absolute top-6 left-0 size-3 rounded-redondo ring-4 ring-background",
            momento === "agora"
              ? "bg-dark"
              : jornada === undefined
                ? "bg-cinza-200"
                : corDoPilar[jornada.pilar].preenchimento,
          )}
        />
        <article
          className={cn(
            "flex flex-col gap-4 rounded-cartao bg-card p-5",
            momento === "agora" && "ring-2 ring-dark",
          )}
        >
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold sm:hidden">
                {intervaloDeHoras(sessao.inicio, sessao.fim)}
              </span>
              {momento === "agora" ? (
                <Badge variant="sucesso">Agora</Badge>
              ) : momento === "encerrada" ? (
                <Badge variant="outline">Encerrada</Badge>
              ) : null}
              <SeloModalidade modalidade={sessao.modalidade} />
            </div>
            <h4 className="text-lg leading-tight font-black tracking-[-0.02em]">
              {sessao.titulo}
            </h4>
          </div>
          <ul className="flex flex-col gap-2 text-sm">
            {sessao.sala === null ? null : (
              <li className="flex items-start gap-2">
                <DoorOpen aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>
                  <span className="sr-only">Sala: </span>
                  {sessao.sala}
                </span>
              </li>
            )}
            {sessao.modalidade === "presencial" ? null : (
              <li className="flex items-start gap-2 text-muted-foreground">
                <Link2 aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>
                  Sala online: o aluno entra pelo app, a partir de 15 minutos
                  antes.
                </span>
              </li>
            )}
            <li className="flex items-start gap-2">
              <BookOpen aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span className="flex min-w-0 flex-col gap-1">
                <span>
                  {curso === undefined
                    ? "Curso que não está mais publicado"
                    : curso.titulo}
                  <span className="text-muted-foreground">
                    {" "}
                    · {tituloDaAula}
                  </span>
                </span>
                {jornada === undefined ? null : (
                  <ChipJornada jornada={jornada} />
                )}
              </span>
            </li>
          </ul>
          {sessao.sala === null ? null : (
            <QrDaSala
              momento={momento}
              empresa={empresa}
              contaAtuaNaEmpresa={contaAtuaNaEmpresa}
            />
          )}
          <GravacaoDaSessao
            sessao={sessao}
            empresaId={empresa.id}
            momento={momento}
          />
        </article>
      </div>
    </li>
  );
}

function QrDaSala({
  momento,
  empresa,
  contaAtuaNaEmpresa,
}: {
  momento: "agora" | "futura" | "encerrada";
  empresa: Empresa;
  contaAtuaNaEmpresa: boolean;
}) {
  if (momento === "encerrada") return null;
  if (!contaAtuaNaEmpresa)
    return (
      <p className="flex items-start gap-2 rounded-quadro bg-muted px-4 py-3 text-sm">
        <QrCode aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          O QR de presença desta sala aparece na tela da sala de uma conta da
          plataforma que atua na {empresa.nome}.
        </span>
      </p>
    );
  return (
    <div className="flex flex-col gap-2 rounded-quadro bg-muted px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2 text-sm">
        <QrCode aria-hidden className="mt-0.5 size-4 shrink-0" />
        {momento === "agora"
          ? "A sessão está acontecendo: projete o QR para os alunos marcarem presença."
          : "O QR de presença aparece na tela da sala durante o horário da sessão."}
      </p>
      <Button
        variant={momento === "agora" ? "default" : "outline"}
        size="sm"
        asChild
      >
        <Link to="/sala">
          <QrCode aria-hidden />
          Abrir QR da sala
        </Link>
      </Button>
    </div>
  );
}

type Passo = "lendo" | "enviando" | "confirmando" | "anexando";

const passos: readonly { readonly id: Passo; readonly rotulo: string }[] = [
  { id: "lendo", rotulo: "Ler o vídeo" },
  { id: "enviando", rotulo: "Enviar" },
  { id: "confirmando", rotulo: "Confirmar" },
  { id: "anexando", rotulo: "Anexar" },
];

type Envio =
  | { readonly fase: "parado" }
  | { readonly fase: "andamento"; readonly passo: Passo; readonly nome: string }
  | { readonly fase: "anexada"; readonly nome: string }
  | {
      readonly fase: "falhou";
      readonly passo: Passo;
      readonly nome: string;
      readonly motivo: string;
    };

type Etapa =
  | { readonly ok: true }
  | { readonly ok: false; readonly passo: Passo; readonly motivo: string };

/** Prazo largo para os bytes, para caber uma gravação longa. */
const prazoEnvioMs = 30 * 60_000;
const prazoLeituraMs = 30_000;

/** A duração vem do próprio arquivo, lida no aparelho antes do envio. */
const lerDuracaoDoVideo = (arquivo: File) =>
  new Promise<
    | { readonly ok: true; readonly segundos: number }
    | { readonly ok: false; readonly motivo: string }
  >((resolver) => {
    const url = URL.createObjectURL(arquivo);
    const video = document.createElement("video");
    let prazo: ReturnType<typeof setTimeout> | null = null;
    const encerrar = (
      resultado:
        | { readonly ok: true; readonly segundos: number }
        | { readonly ok: false; readonly motivo: string },
    ) => {
      if (prazo !== null) clearTimeout(prazo);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolver(resultado);
    };
    prazo = setTimeout(
      () =>
        encerrar({
          ok: false,
          motivo:
            "O navegador não leu a duração do vídeo em 30 segundos. Nada foi enviado.",
        }),
      prazoLeituraMs,
    );
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duracao = video.duration;
      encerrar(
        Number.isFinite(duracao) && duracao > 0
          ? { ok: true, segundos: Math.round(duracao) }
          : {
              ok: false,
              motivo:
                "O arquivo não informa a duração do vídeo. Nada foi enviado.",
            },
      );
    };
    video.onerror = () =>
      encerrar({
        ok: false,
        motivo:
          "O navegador não conseguiu abrir este vídeo. Confira se é um MP4 válido. Nada foi enviado.",
      });
    video.src = url;
  });

const ehMp4 = (arquivo: File) =>
  arquivo.type === "video/mp4" ||
  (arquivo.type === "" && arquivo.name.toLowerCase().endsWith(".mp4"));

function GravacaoDaSessao({
  sessao,
  empresaId,
  momento,
}: {
  sessao: SessaoAoVivo;
  empresaId: EmpresaId;
  momento: "agora" | "futura" | "encerrada";
}) {
  const { cliente, enviarUpload } = Route.useRouteContext();
  const router = useRouter();
  const idCampo = useId();
  const [envio, setEnvio] = useState<Envio>({ fase: "parado" });
  const [arrastando, setArrastando] = useState(false);
  const ocupado = envio.fase === "andamento";

  async function anexar(arquivo: File) {
    if (ocupado) return;
    const nome = arquivo.name;
    if (!ehMp4(arquivo)) {
      setEnvio({
        fase: "falhou",
        passo: "lendo",
        nome,
        motivo:
          "Este arquivo não é MP4. Exporte a gravação em MP4 e tente de novo.",
      });
      return;
    }
    const avancar = (passo: Passo) =>
      setEnvio({ fase: "andamento", passo, nome });
    const etapa = await enviarGravacao(arquivo, avancar);
    if (!etapa.ok) {
      setEnvio({
        fase: "falhou",
        passo: etapa.passo,
        nome,
        motivo: etapa.motivo,
      });
      return;
    }
    setEnvio({ fase: "anexada", nome });
    void router.invalidate();
  }

  /**
   * Sobe o MP4 direto para o armazenamento pela URL assinada, confirma o
   * arquivo na Mídia e anexa à sessão. Cada passo que falha para ali e diz
   * qual foi e o que já aconteceu.
   */
  async function enviarGravacao(
    arquivo: File,
    avancar: (passo: Passo) => void,
  ): Promise<Etapa> {
    avancar("lendo");
    const duracao = await lerDuracaoDoVideo(arquivo);
    if (!duracao.ok)
      return { ok: false, passo: "lendo", motivo: duracao.motivo };

    avancar("enviando");
    const reserva = await executar((signal) =>
      cliente.midia.pedirUrlUpload(
        {
          nomeArquivo: arquivo.name,
          escopo: "catalogo",
          contentType: "video/mp4",
        },
        { signal },
      ),
    );
    if (!reserva.ok)
      return {
        ok: false,
        passo: "enviando",
        motivo: `${motivoDaFalha("reservar o envio", reserva)} Nada foi enviado.`,
      };
    const [erroEnvio, resposta] = await safe(
      comPrazo(
        prazoEnvioMs,
        "O navegador parou de esperar o envio depois de 30 minutos. O vídeo não foi confirmado nem anexado.",
        (signal) => enviarUpload(reserva.valor, arquivo, signal),
      ),
    );
    if (erroEnvio !== null)
      return {
        ok: false,
        passo: "enviando",
        motivo:
          erroEnvio instanceof PrazoVencido
            ? erroEnvio.message
            : `A conexão com o armazenamento caiu durante o envio: ${erroEnvio instanceof Error ? erroEnvio.message : String(erroEnvio)}`,
      };
    if (!resposta.ok)
      return {
        ok: false,
        passo: "enviando",
        motivo: `O armazenamento recusou o arquivo (HTTP ${resposta.status}). O vídeo não foi anexado.`,
      };

    avancar("confirmando");
    const confirmado = await executar((signal) =>
      cliente.midia.confirmarUpload(
        {
          arquivoId: reserva.valor.arquivoId,
          nomeArquivo: arquivo.name,
          escopo: "catalogo",
          tipo: "video",
          tamanhoBytes: arquivo.size,
          duracaoSegundos: duracao.segundos,
        },
        { signal },
      ),
    );
    if (!confirmado.ok)
      return {
        ok: false,
        passo: "confirmando",
        motivo: `O vídeo subiu, mas a Mídia não o confirmou. ${motivoDaFalha("confirmar o arquivo", confirmado)}`,
      };

    avancar("anexando");
    const anexada = await executar((signal) =>
      cliente.eventosAoVivo.anexarGravacao(
        {
          empresaId,
          sessaoId: sessao.id,
          arquivoId: confirmado.valor.id,
        },
        { signal },
      ),
    );
    if (!anexada.ok)
      return {
        ok: false,
        passo: "anexando",
        motivo: `O vídeo foi salvo, mas não ficou ligado à sessão. ${motivoDaFalha("anexar a gravação", anexada)}`,
      };
    return { ok: true };
  }

  if (
    envio.fase === "anexada" ||
    (envio.fase === "parado" && sessao.gravacaoId !== null)
  )
    return (
      <div className="flex flex-col gap-3 rounded-quadro bg-check-16 px-4 py-3">
        <p className="flex items-center gap-3 text-sm font-bold" role="status">
          <span className="grid size-7 shrink-0 place-items-center rounded-redondo bg-check text-light">
            <Check aria-hidden className="size-4" />
          </span>
          {envio.fase === "anexada"
            ? `Gravação anexada: ${envio.nome}`
            : "Gravação anexada"}
        </p>
        {envio.fase === "anexada" ? <Passos envio={envio} /> : null}
      </div>
    );

  const campo = (
    <input
      id={idCampo}
      type="file"
      accept="video/mp4,.mp4"
      className="sr-only"
      disabled={ocupado}
      onChange={(evento) => {
        const arquivos = evento.currentTarget.files;
        const arquivo = arquivos === null ? null : arquivos.item(0);
        evento.currentTarget.value = "";
        if (arquivo !== null) void anexar(arquivo);
      }}
    />
  );
  const aoSoltar = {
    onDragOver: (evento: DragEvent<HTMLElement>) => {
      evento.preventDefault();
      evento.dataTransfer.dropEffect = ocupado ? "none" : "copy";
      if (!ocupado) setArrastando(true);
    },
    onDragLeave: () => setArrastando(false),
    onDrop: (evento: DragEvent<HTMLElement>) => {
      evento.preventDefault();
      setArrastando(false);
      if (ocupado) return;
      if (evento.dataTransfer.files.length !== 1) {
        setEnvio({
          fase: "falhou",
          passo: "lendo",
          nome: "",
          motivo: "Arraste um arquivo de cada vez.",
        });
        return;
      }
      const arquivo = evento.dataTransfer.files.item(0);
      if (arquivo !== null) void anexar(arquivo);
    },
  };

  if (envio.fase === "andamento")
    return (
      <div className="flex flex-col gap-3 rounded-quadro border border-border px-4 py-3">
        <p className="flex items-center gap-2 text-sm font-bold" role="status">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Enviando {envio.nome}. Não feche esta tela.
        </p>
        <Passos envio={envio} />
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      {envio.fase === "falhou" ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-quadro bg-amarelo px-4 py-3"
        >
          <p className="flex items-start gap-2 text-sm font-bold">
            <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />A gravação
            não foi anexada.
          </p>
          {envio.nome === "" ? null : <Passos envio={envio} />}
          <p className="text-sm">{envio.motivo}</p>
        </div>
      ) : null}
      {momento === "futura" && envio.fase === "parado" ? (
        <label
          htmlFor={idCampo}
          {...aoSoltar}
          className={cn(
            "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-pilula border border-input bg-card px-5 text-sm font-bold transition-colors hover:border-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring sm:w-fit",
            arrastando && "border-dashed border-foreground bg-muted",
          )}
        >
          <Upload aria-hidden className="size-4" />
          Anexar gravação (MP4)
          {campo}
        </label>
      ) : (
        <label
          htmlFor={idCampo}
          {...aoSoltar}
          className={cn(
            "flex cursor-pointer flex-col items-center gap-2 rounded-quadro border-2 border-dashed border-cinza-100 px-4 py-6 text-center transition-colors hover:border-dark has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
            arrastando && "border-dark bg-muted",
          )}
        >
          <span className="grid size-11 place-items-center rounded-redondo bg-muted">
            {envio.fase === "falhou" ? (
              <RotateCw aria-hidden className="size-5" />
            ) : (
              <Upload aria-hidden className="size-5" />
            )}
          </span>
          <span className="font-bold">
            {arrastando
              ? "Solte o vídeo aqui"
              : envio.fase === "falhou"
                ? "Escolher o vídeo de novo"
                : "Anexar a gravação"}
          </span>
          <span className="text-sm text-muted-foreground">
            Arraste o MP4 para cá ou toque para escolher. Ele vira a aula em
            vídeo desta sessão.
          </span>
          {campo}
        </label>
      )}
    </div>
  );
}

function Passos({ envio }: { envio: Exclude<Envio, { fase: "parado" }> }) {
  const indiceAtual =
    envio.fase === "anexada"
      ? passos.length
      : passos.findIndex((passo) => passo.id === envio.passo);
  return (
    <ol className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-4">
      {passos.map((passo, indice) => {
        const estado =
          indice < indiceAtual
            ? "feito"
            : indice === indiceAtual
              ? envio.fase === "falhou"
                ? "falhou"
                : "andando"
              : "esperando";
        return (
          <li
            key={passo.id}
            className={cn(
              "flex items-center gap-2 text-sm",
              estado === "esperando" ? "text-muted-foreground" : "font-bold",
            )}
          >
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-redondo",
                estado === "feito" && "bg-check text-light",
                estado === "andando" && "bg-dark text-light",
                estado === "falhou" && "bg-coral-escuro text-light",
                estado === "esperando" && "border border-cinza-200",
              )}
            >
              {estado === "feito" ? (
                <Check aria-hidden className="size-3.5" />
              ) : estado === "andando" ? (
                <LoaderCircle aria-hidden className="size-3.5 animate-spin" />
              ) : estado === "falhou" ? (
                <CircleX aria-hidden className="size-3.5" />
              ) : (
                <span className="text-xs">{indice + 1}</span>
              )}
            </span>
            {passo.rotulo}
            <span className="sr-only">
              {estado === "feito"
                ? " (feito)"
                : estado === "andando"
                  ? " (em andamento)"
                  : estado === "falhou"
                    ? " (falhou)"
                    : " (a seguir)"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

type Aulas =
  | { readonly fase: "sem_curso" }
  | { readonly fase: "lendo" }
  | { readonly fase: "pronto"; readonly aulas: readonly AulaDaSessao[] }
  | { readonly fase: "falhou"; readonly motivo: string };

const somarMinutos = (iso: string, minutos: number) =>
  new Date(Date.parse(iso) + minutos * 60_000).toISOString();

const pacotePorModalidade: Readonly<Record<ModalidadeEvento, string>> = {
  online: "O aluno entra pelo link, de 15 minutos antes até o fim.",
  presencial: "O aluno marca presença lendo o QR projetado na sala.",
  hibrido: "Na sala, presença pelo QR; online, pelo link.",
};

function NovaSessao({
  aberto,
  aoFechar,
  aoCriar,
  evento,
  empresa,
  jornadas,
  cursos,
}: {
  aberto: boolean;
  aoFechar: () => void;
  aoCriar: (sessao: SessaoAoVivo) => void;
  evento: Leitura["evento"];
  empresa: Empresa;
  jornadas: readonly Jornada[];
  cursos: readonly CursoDaSessao[];
}) {
  const { cliente } = Route.useRouteContext();
  // A sugestão começa onde a última sessão termina, ou no início do evento.
  const ultima = [...evento.sessoes].sort(
    (a, b) => Date.parse(b.fim) - Date.parse(a.fim),
  )[0];
  const inicioSugerido = ultima === undefined ? evento.inicio : ultima.fim;
  const sugestaoInicio = camposDoInstante(inicioSugerido);
  const sugestaoFim = camposDoInstante(somarMinutos(inicioSugerido, 60));

  const [titulo, setTitulo] = useState("");
  const [data, setData] = useState(sugestaoInicio.data);
  const [horaInicio, setHoraInicio] = useState(sugestaoInicio.hora);
  const [horaFim, setHoraFim] = useState(sugestaoFim.hora);
  const [modalidade, setModalidade] = useState<ModalidadeEvento>(
    evento.modalidade,
  );
  const [sala, setSala] = useState("");
  const [link, setLink] = useState("");
  const [jornadaId, setJornadaId] = useState<JornadaId>(evento.jornadaId);
  const [cursoId, setCursoId] = useState<CursoId | null>(null);
  const [aulaId, setAulaId] = useState<AulaId | null>(null);
  const [aulas, setAulas] = useState<Aulas>({ fase: "sem_curso" });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pedidoAulas = useRef(0);

  const cursosDaJornada = cursos.filter((item) => item.jornadaId === jornadaId);
  const noPacote = (curso: CursoDaSessao) =>
    sessaoNoPacote(empresa.pacote, {
      jornadaId: curso.jornadaId,
      cursoId: curso.id,
    });
  const dentro = cursosDaJornada.filter(noPacote);
  const fora = cursosDaJornada.filter((curso) => !noPacote(curso));
  const curso = cursos.find((item) => item.id === cursoId);
  const foraDoPacote = curso !== undefined && !noPacote(curso);

  const inicio = instanteDosCampos(data, horaInicio);
  const fim = instanteDosCampos(data, horaFim);
  const temSala = modalidade !== "online";
  const temLink = modalidade !== "presencial";

  async function carregarAulas(id: CursoId) {
    pedidoAulas.current += 1;
    const pedido = pedidoAulas.current;
    setAulas({ fase: "lendo" });
    const resultado = await lerAulasDoCurso(cliente, id);
    // Só a resposta do último curso escolhido vale.
    if (pedido !== pedidoAulas.current) return;
    setAulas(
      resultado.ok
        ? { fase: "pronto", aulas: resultado.valor }
        : {
            fase: "falhou",
            motivo: motivoDaFalha("ler as aulas do curso", resultado),
          },
    );
  }

  function escolherJornada(id: JornadaId) {
    setJornadaId(id);
    setCursoId(null);
    setAulaId(null);
    pedidoAulas.current += 1;
    setAulas({ fase: "sem_curso" });
  }

  function escolherCurso(valor: string) {
    const escolhido = cursos.find((item) => item.id === valor);
    if (escolhido === undefined) return;
    setCursoId(escolhido.id);
    setAulaId(null);
    void carregarAulas(escolhido.id);
  }

  const montar = (): CriarSessaoAoVivo | string => {
    if (titulo.trim() === "") return "Dê um título à sessão.";
    if (inicio === null || fim === null)
      return "Informe o dia e os horários de início e de fim.";
    if (Date.parse(fim) <= Date.parse(inicio))
      return "A sessão precisa terminar depois de começar.";
    if (curso === undefined) return "Escolha o curso da sessão.";
    if (aulaId === null) return "Escolha a aula da sessão.";
    if (temSala && sala.trim() === "") return "Diga em que sala acontece.";
    if (temLink && !URL.canParse(link.trim()))
      return "O link da sala online precisa ser um endereço completo, com https://.";
    const dados = {
      empresaId: empresa.id,
      eventoId: evento.id,
      titulo: titulo.trim(),
      inicio,
      fim,
      jornadaId,
      cursoId: curso.id,
      aulaId,
    };
    switch (modalidade) {
      case "online":
        return { ...dados, modalidade, sala: null, link: link.trim() };
      case "presencial":
        return { ...dados, modalidade, sala: sala.trim(), link: null };
      case "hibrido":
        return { ...dados, modalidade, sala: sala.trim(), link: link.trim() };
    }
  };

  async function criar(formulario: FormEvent<HTMLFormElement>) {
    formulario.preventDefault();
    if (enviando) return;
    const entrada = montar();
    if (typeof entrada === "string") {
      setErro(entrada);
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await executar((signal) =>
      cliente.eventosAoVivo.criarSessao(entrada, { signal }),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("criar a sessão", resultado));
      return;
    }
    aoCriar(resultado.valor);
  }

  const gruposDeAulas =
    aulas.fase === "pronto"
      ? aulas.aulas.reduce<{ modulo: string; aulas: AulaDaSessao[] }[]>(
          (grupos, aula) => {
            const ultimo = grupos.at(-1);
            if (ultimo !== undefined && ultimo.modulo === aula.modulo)
              ultimo.aulas.push(aula);
            else grupos.push({ modulo: aula.modulo, aulas: [aula] });
            return grupos;
          },
          [],
        )
      : [];

  return (
    <Dialog
      open={aberto}
      onOpenChange={(abrir) => {
        if (!abrir && !enviando) aoFechar();
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto md:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nova sessão</DialogTitle>
          <DialogDescription>
            Em {evento.titulo}.{" "}
            {intervaloDeHoras(evento.inicio, fimDoEvento(evento).toISOString())}{" "}
            no dia do evento.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-6"
          onSubmit={(formulario) => void criar(formulario)}
        >
          <fieldset className="flex flex-col gap-5" disabled={enviando}>
            <Campo id="sessao-titulo" rotulo="Título da sessão">
              <Input
                id="sessao-titulo"
                required
                placeholder="Perguntas e respostas com a turma"
                value={titulo}
                onChange={(campo) => setTitulo(campo.target.value)}
              />
            </Campo>

            <div className="grid gap-4 sm:grid-cols-3">
              <Campo id="sessao-data" rotulo="Dia">
                <Input
                  id="sessao-data"
                  type="date"
                  required
                  value={data}
                  onChange={(campo) => setData(campo.target.value)}
                />
              </Campo>
              <Campo id="sessao-inicio" rotulo="Começa">
                <Input
                  id="sessao-inicio"
                  type="time"
                  step={300}
                  required
                  value={horaInicio}
                  onChange={(campo) => setHoraInicio(campo.target.value)}
                />
              </Campo>
              <Campo id="sessao-fim" rotulo="Termina">
                <Input
                  id="sessao-fim"
                  type="time"
                  step={300}
                  required
                  value={horaFim}
                  onChange={(campo) => setHoraFim(campo.target.value)}
                />
              </Campo>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-sm font-bold">Modalidade</p>
              <EscolhaModalidade
                rotulo="Modalidade da sessão"
                valor={modalidade}
                aoEscolher={setModalidade}
              />
              <p className="text-sm text-muted-foreground">
                {pacotePorModalidade[modalidade]}
              </p>
            </div>

            {temSala || temLink ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {temSala ? (
                  <Campo id="sessao-sala" rotulo="Sala">
                    <Input
                      id="sessao-sala"
                      required
                      placeholder="Auditório do 3º andar"
                      value={sala}
                      onChange={(campo) => setSala(campo.target.value)}
                    />
                  </Campo>
                ) : null}
                {temLink ? (
                  <Campo
                    id="sessao-link"
                    rotulo="Link da sala online"
                    className={temSala ? "" : "sm:col-span-2"}
                  >
                    <Input
                      id="sessao-link"
                      type="url"
                      inputMode="url"
                      required
                      placeholder="https://"
                      value={link}
                      onChange={(campo) => setLink(campo.target.value)}
                    />
                  </Campo>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-col gap-3">
              <p className="text-sm font-bold" id="sessao-jornada-rotulo">
                Jornada
              </p>
              <div role="radiogroup" aria-labelledby="sessao-jornada-rotulo">
                <SeletorJornada
                  nome="sessao-jornada"
                  jornadas={jornadas}
                  valor={jornadaId}
                  aoEscolher={escolherJornada}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-2">
                <label htmlFor="sessao-curso" className="text-sm font-bold">
                  Curso
                </label>
                <Select
                  value={cursoId === null ? "" : cursoId}
                  onValueChange={escolherCurso}
                  disabled={cursosDaJornada.length === 0}
                >
                  <SelectTrigger id="sessao-curso">
                    <SelectValue
                      placeholder={
                        cursosDaJornada.length === 0
                          ? "Nenhum curso publicado"
                          : "Escolha o curso"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {dentro.length === 0 ? null : (
                      <SelectGroup>
                        <SelectLabel>No pacote de {empresa.nome}</SelectLabel>
                        {dentro.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.titulo}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    )}
                    {fora.length === 0 ? null : (
                      <SelectGroup>
                        <SelectLabel>Fora do pacote</SelectLabel>
                        {fora.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.titulo}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <label htmlFor="sessao-aula" className="text-sm font-bold">
                  Aula
                </label>
                <Select
                  value={aulaId === null ? "" : aulaId}
                  onValueChange={(valor) => {
                    if (aulas.fase !== "pronto") return;
                    const escolhida = aulas.aulas.find(
                      (item) => item.id === valor,
                    );
                    if (escolhida !== undefined) setAulaId(escolhida.id);
                  }}
                  disabled={aulas.fase !== "pronto" || aulas.aulas.length === 0}
                >
                  <SelectTrigger id="sessao-aula">
                    <SelectValue
                      placeholder={
                        aulas.fase === "sem_curso"
                          ? "Escolha o curso antes"
                          : aulas.fase === "lendo"
                            ? "Carregando as aulas"
                            : aulas.fase === "falhou"
                              ? "Aulas não carregadas"
                              : aulas.aulas.length === 0
                                ? "Nenhuma aula publicada"
                                : "Escolha a aula"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {gruposDeAulas.map((grupo) => (
                      <SelectGroup key={grupo.modulo}>
                        <SelectLabel>{grupo.modulo}</SelectLabel>
                        {grupo.aulas.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.titulo}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {aulas.fase === "falhou" && curso !== undefined ? (
              <AvisoFalha>
                <span className="flex flex-col gap-2">
                  {aulas.motivo}
                  <button
                    type="button"
                    className="w-fit underline underline-offset-4"
                    onClick={() => void carregarAulas(curso.id)}
                  >
                    Tentar de novo
                  </button>
                </span>
              </AvisoFalha>
            ) : null}
            {foraDoPacote ? (
              <p className="rounded-quadro bg-amarelo px-4 py-3 text-sm font-bold">
                Este curso está fora do pacote de {empresa.nome}: a sessão é
                criada, mas os alunos da empresa não a verão.
              </p>
            ) : null}
          </fieldset>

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
              {enviando ? "Criando" : "Criar sessão"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
