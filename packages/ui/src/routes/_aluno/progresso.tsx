import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { LinkDoSelo } from "@/componentes/certificado";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import {
  Award,
  BookOpenCheck,
  Check,
  Clock,
  Lock,
  Minus,
  Plus,
  Target,
} from "lucide-react";

import { META_SEMANAL_MAXIMA, META_SEMANAL_MINIMA } from "@mind/contrato";
import type { Certificado, Jornada, MetaSemanal } from "@mind/contrato";

import { EstadoVazio, TelaErro } from "../../componentes/estados";
import {
  BarraProgresso,
  EtiquetaJornada,
  corDoPilar,
} from "../../componentes/pilar";
import { Button, buttonVariants } from "@/componentes/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/componentes/ui/dialog";
import { chamar } from "../../contrato/erros";
import { juntarAoCatalogo } from "../../lib/catalogo";
import { executar } from "../../lib/chamada";
import { resultadoDe } from "../../lib/operacao-tela";
import { CarregarMais, TAMANHO_PAGINA, usePaginas } from "../../lib/paginacao";
import { cn } from "@/lib/utils";
import {
  formatarDataCurta,
  formatarDataLonga,
  formatarHoras,
  plural,
} from "../../lib/formato";
import { Card } from "@/componentes/ui/card";
import { EsqueletoProgresso } from "@/componentes/esqueletos";

export const Route = createFileRoute("/_aluno/progresso")({
  loader: async ({ context: { cliente } }) => {
    // A falha de qualquer leitura chega à tela como valor, com a causa.
    const leitura = await resultadoDe(() =>
      Promise.all([
        cliente.progresso.meu(),
        cliente.conteudo.catalogo(),
        cliente.progresso.minhasReflexoes({
          aulaId: null,
          limite: TAMANHO_PAGINA,
          cursor: null,
        }),
      ]),
    );
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    const [progresso, catalogo, reflexoes] = leitura.valor;
    return { ok: true, progresso, catalogo, reflexoes } as const;
  },
  head: () => ({ meta: [{ title: "Meu progresso · Trilhas" }] }),
  pendingComponent: EsqueletoProgresso,
  component: TelaProgresso,
});

const diasDaSemana = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

/** As setas, Home e End mudam a meta, como num campo numérico. */
const teclaDaMeta = (tecla: string, atual: number): number | null => {
  if (tecla === "ArrowUp" || tecla === "ArrowRight") return atual + 1;
  if (tecla === "ArrowDown" || tecla === "ArrowLeft") return atual - 1;
  if (tecla === "Home") return META_SEMANAL_MINIMA;
  if (tecla === "End") return META_SEMANAL_MAXIMA;
  return null;
};

const opcoesMeta = Array.from(
  { length: META_SEMANAL_MAXIMA - META_SEMANAL_MINIMA + 1 },
  (_, indice) => META_SEMANAL_MINIMA + indice,
);

/** Altura de cada número da roda, em px: a rolagem para em múltiplos dela. */
const ALTURA_ITEM_RODA = 48;

/**
 * No celular, uma roda de rolagem como a do alarme; no computador, o número
 * com menos e mais. Os dois ficam nos limites do contrato.
 */
function SeletorMeta({
  valor,
  mudar,
}: {
  valor: number;
  mudar: (valor: number) => void;
}) {
  const roda = useRef<HTMLDivElement>(null);
  const rotulo = plural(valor, "aula por semana", "aulas por semana");
  const aoTeclar = (evento: KeyboardEvent<HTMLDivElement>) => {
    const novo = teclaDaMeta(evento.key, valor);
    if (novo === null) return;
    evento.preventDefault();
    mudar(novo);
  };

  // Quando o valor muda por tecla ou toque num número, a roda vai até ele.
  useEffect(() => {
    const elemento = roda.current;
    if (elemento === null) return;
    const alvo = (valor - META_SEMANAL_MINIMA) * ALTURA_ITEM_RODA;
    if (Math.abs(elemento.scrollTop - alvo) >= ALTURA_ITEM_RODA / 2) {
      elemento.scrollTo({ top: alvo });
    }
  }, [valor]);

  return (
    <>
      <div className="mx-auto flex w-full max-w-56 flex-col items-center gap-2 md:hidden">
        <div className="relative w-full">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-1/2 h-12 -translate-y-1/2 rounded-quadro bg-muted"
          />
          <div
            ref={roda}
            role="spinbutton"
            tabIndex={0}
            aria-label="Aulas por semana"
            aria-valuemin={META_SEMANAL_MINIMA}
            aria-valuemax={META_SEMANAL_MAXIMA}
            aria-valuenow={valor}
            aria-valuetext={rotulo}
            onKeyDown={aoTeclar}
            onScroll={(evento) => {
              const indice = Math.round(
                evento.currentTarget.scrollTop / ALTURA_ITEM_RODA,
              );
              const novo = META_SEMANAL_MINIMA + indice;
              if (novo !== valor) mudar(novo);
            }}
            className="relative h-60 w-full snap-y snap-mandatory overflow-y-auto overscroll-contain py-24 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {opcoesMeta.map((opcao) => {
              const distancia = Math.abs(opcao - valor);
              return (
                <button
                  key={opcao}
                  type="button"
                  tabIndex={-1}
                  aria-hidden
                  onClick={() => mudar(opcao)}
                  className={cn(
                    "flex h-12 w-full snap-center items-center justify-center font-black tabular-nums transition-[opacity,font-size] duration-150",
                    distancia === 0
                      ? "text-titulo-3"
                      : distancia === 1
                        ? "text-lg opacity-50"
                        : "text-base opacity-20",
                  )}
                >
                  {opcao}
                </button>
              );
            })}
          </div>
        </div>
        <span className="text-sm font-bold text-muted-foreground">
          {valor === 1 ? "aula por semana" : "aulas por semana"}
        </span>
      </div>

      <div className="hidden items-center justify-center gap-6 py-2 md:flex">
        <Button
          variant="outline"
          size="icon"
          onClick={() => mudar(valor - 1)}
          disabled={valor <= META_SEMANAL_MINIMA}
          aria-label="Uma aula a menos"
        >
          <Minus aria-hidden />
        </Button>
        <div
          role="spinbutton"
          tabIndex={0}
          aria-label="Aulas por semana"
          aria-valuemin={META_SEMANAL_MINIMA}
          aria-valuemax={META_SEMANAL_MAXIMA}
          aria-valuenow={valor}
          aria-valuetext={rotulo}
          onKeyDown={aoTeclar}
          className="flex min-w-32 flex-col items-center rounded-quadro px-2"
        >
          <span className="text-titulo-1 leading-none font-black tabular-nums">
            {valor}
          </span>
          <span className="text-sm font-bold text-muted-foreground">
            {valor === 1 ? "aula por semana" : "aulas por semana"}
          </span>
        </div>
        <Button
          variant="outline"
          size="icon"
          onClick={() => mudar(valor + 1)}
          disabled={valor >= META_SEMANAL_MAXIMA}
          aria-label="Uma aula a mais"
        >
          <Plus aria-hidden />
        </Button>
      </div>
    </>
  );
}

function AjustarMeta({ meta }: { meta: MetaSemanal }) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [escolha, setEscolha] = useState(meta.aulasPorSemana);
  const mudar = (valor: number) =>
    setEscolha(
      Math.min(META_SEMANAL_MAXIMA, Math.max(META_SEMANAL_MINIMA, valor)),
    );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    const resultado = await chamar(
      cliente.progresso.definirMetaSemanal({ aulasPorSemana: escolha }),
    );
    setSalvando(false);
    if (!resultado.ok) {
      setErro(`Não conseguimos salvar a meta: ${resultado.mensagem}`);
      return;
    }
    setAberto(false);
    await router.invalidate();
  };

  return (
    <Dialog
      open={aberto}
      onOpenChange={(valor) => {
        setAberto(valor);
        if (valor) setEscolha(meta.aulasPorSemana);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {meta.origem === "padrao" ? "Escolher minha meta" : "Ajustar meta"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quantas aulas por semana?</DialogTitle>
          <DialogDescription>
            Escolha um ritmo que caiba na sua semana. A meta recomeça toda
            segunda e faltar um dia não zera nada.
          </DialogDescription>
        </DialogHeader>
        <SeletorMeta valor={escolha} mudar={mudar} />
        {erro === null ? null : (
          <p role="alert" className="text-sm font-bold text-destructive">
            {erro}
          </p>
        )}
        <Button onClick={salvar} disabled={salvando}>
          Salvar meta
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function Numero({
  valor,
  rotulo,
  Icone,
}: {
  valor: string;
  rotulo: string;
  Icone: typeof Clock;
}) {
  return (
    <Card asChild className="gap-3 p-5">
      <div>
        <Icone aria-hidden className="size-5 text-muted-foreground" />
        <p className="flex flex-col gap-1">
          <span className="text-titulo-2 leading-none font-black md:text-numero">
            {valor}
          </span>
          <span className="text-sm font-bold text-muted-foreground">
            {rotulo}
          </span>
        </p>
      </div>
    </Card>
  );
}

function TelaProgresso() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <Progresso {...dados} />;
}

function Progresso({
  progresso,
  catalogo,
  reflexoes,
}: Extract<(typeof Route)["types"]["loaderData"], { ok: true }>) {
  const { cliente } = Route.useRouteContext();
  const diario = usePaginas(reflexoes, (cursor) =>
    executar((signal) =>
      cliente.progresso.minhasReflexoes(
        { aulaId: null, limite: TAMANHO_PAGINA, cursor },
        { signal },
      ),
    ),
  );
  const meta = progresso.metaSemanal;
  const hoje = new Date();
  const chaveHoje = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  // Em andamento primeiro; os concluídos continuam na lista, com a marca.
  const concluido = (curso: { aulasConcluidas: number; totalAulas: number }) =>
    curso.aulasConcluidas >= curso.totalAulas;
  // O Progresso cita cursos e jornadas pelo id; a tela junta ao catálogo o
  // que veio, sem conferir se os dois módulos concordam (§2.3).
  const seusCursos = juntarAoCatalogo(
    [
      ...progresso.cursos.filter((curso) => !concluido(curso)),
      ...progresso.cursos.filter(concluido),
    ],
    catalogo.jornadas,
  );
  const certificados = progresso.certificados.flatMap(
    (
      certificado,
    ): readonly {
      certificado: Certificado;
      jornada: Jornada;
      titulo: string;
    }[] =>
      certificado.tipo === "curso"
        ? juntarAoCatalogo([certificado], catalogo.jornadas).map(
            ({ curso, jornada }) => ({
              certificado,
              jornada,
              titulo: curso.titulo,
            }),
          )
        : catalogo.jornadas
            .filter(({ jornada }) => jornada.id === certificado.jornadaId)
            .map(({ jornada }) => ({
              certificado,
              jornada,
              titulo: `Jornada ${jornada.nome} · ${jornada.tema}`,
            })),
  );
  const reflexoesDoDiario = juntarAoCatalogo(diario.itens, catalogo.jornadas);

  return (
    <div className="flex flex-col gap-12 pt-4 md:pt-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-titulo-2 md:text-titulo-1">
          Seu ritmo, no seu tempo<span className="text-coral">.</span>
        </h1>
        <p className="leitura text-corpo text-muted-foreground">
          O que você já fez, a meta que escolheu e o que escreveu pelo caminho.
        </p>
      </header>

      {/* No computador fica tudo numa linha: o texto, os dias e o ajuste,
          sem um vão entre os dias e o botão. */}
      <Card
        asChild
        className="gap-4 p-5 md:grid md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center md:gap-8 md:p-6"
      >
        <section aria-labelledby="titulo-meta">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between md:contents">
            <div className="flex flex-col gap-1 md:order-1">
              <h2
                id="titulo-meta"
                className="text-lg font-black tracking-[-0.02em]"
              >
                Meta da semana: {meta.semana.aulasConcluidas} de{" "}
                {plural(meta.aulasPorSemana, "aula", "aulas")}
              </h2>
              <p className="text-sm text-muted-foreground">
                {meta.origem === "padrao"
                  ? "Esta é uma sugestão inicial. Escolha o ritmo que faz sentido para você."
                  : meta.semana.aulasConcluidas >= meta.aulasPorSemana
                    ? "Meta da semana cumprida. O que vier agora é bônus."
                    : "A semana recomeça na segunda. Faltar um dia não zera nada."}
              </p>
            </div>
            <div className="md:order-3">
              <AjustarMeta meta={meta} />
            </div>
          </div>
          <ol
            className="flex max-w-md justify-between gap-1 md:order-2 md:max-w-none md:gap-3"
            aria-label="Aulas concluídas por dia"
          >
            {meta.semana.dias.map((dia, indice) => (
              <li key={dia.data} className="flex flex-col items-center gap-1">
                <span
                  aria-hidden
                  className={cn(
                    "grid size-7 place-items-center rounded-redondo text-xs font-black",
                    dia.aulasConcluidas > 0
                      ? "bg-primary text-primary-foreground"
                      : "bg-background text-muted-foreground",
                    dia.data === chaveHoje &&
                      "outline-2 outline-offset-2 outline-dark",
                  )}
                >
                  {dia.aulasConcluidas > 0 ? dia.aulasConcluidas : ""}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "text-xs font-bold",
                    dia.data === chaveHoje
                      ? "text-dark"
                      : "text-muted-foreground",
                  )}
                >
                  {diasDaSemana[indice]}
                </span>
                <span className="sr-only">
                  {diasDaSemana[indice]}
                  {dia.data === chaveHoje ? ", hoje" : ""}:{" "}
                  {plural(
                    dia.aulasConcluidas,
                    "aula concluída",
                    "aulas concluídas",
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </Card>

      <section
        aria-label="Números"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <Numero
          valor={String(progresso.totais.aulasConcluidas)}
          rotulo={
            progresso.totais.aulasConcluidas === 1
              ? "aula concluída"
              : "aulas concluídas"
          }
          Icone={BookOpenCheck}
        />
        <Numero
          valor={formatarHoras(progresso.totais.minutosEstudados)}
          rotulo="de estudo"
          Icone={Clock}
        />
        <Numero
          valor={String(progresso.totais.cursosConcluidos)}
          rotulo={
            progresso.totais.cursosConcluidos === 1
              ? "curso concluído"
              : "cursos concluídos"
          }
          Icone={Target}
        />
        <Numero
          valor={String(progresso.certificados.length)}
          rotulo={
            progresso.certificados.length === 1 ? "certificado" : "certificados"
          }
          Icone={Award}
        />
      </section>

      <section
        aria-labelledby="titulo-andamento"
        className="flex flex-col gap-4"
      >
        <h2
          id="titulo-andamento"
          className="text-lg font-black tracking-[-0.02em]"
        >
          Seus cursos
        </h2>
        {seusCursos.length === 0 ? (
          <EstadoVazio
            titulo="Nenhum curso ainda"
            acao={
              <Link to="/catalogo" className={buttonVariants()}>
                Escolher um curso
              </Link>
            }
          >
            Quando você começar um curso, ele aparece aqui com o quanto falta.
          </EstadoVazio>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {seusCursos.map(({ item: andamento, curso, jornada }) => {
              const terminado = concluido(andamento);
              return (
                <li key={andamento.cursoId}>
                  <Card
                    asChild
                    className="gap-3 p-5 transition-transform duration-200 ease-mind hover:-translate-y-0.5"
                  >
                    <Link to="/cursos/$cursoId" params={{ cursoId: curso.id }}>
                      <EtiquetaJornada
                        pilar={jornada.pilar}
                        nome={jornada.nome}
                        tema={jornada.tema}
                        className="w-fit"
                      />
                      <span className="text-lg font-black tracking-[-0.02em]">
                        {curso.titulo}
                      </span>
                      {terminado ? (
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                          <Check aria-hidden className="size-4" />
                          Concluído ·{" "}
                          {plural(andamento.totalAulas, "aula", "aulas")}
                        </span>
                      ) : (
                        <>
                          {/* O número logo abaixo já diz até onde foi: sem o traço no fim da barra. */}
                          <BarraProgresso
                            fracao={
                              andamento.aulasConcluidas / andamento.totalAulas
                            }
                            pilar={jornada.pilar}
                            rotulo={`Progresso em ${curso.titulo}`}
                            className="*:data-[slot=progress-indicator]:border-r-0"
                          />
                          <span className="text-sm font-bold">
                            {andamento.aulasConcluidas} de{" "}
                            {plural(andamento.totalAulas, "aula", "aulas")}
                          </span>
                        </>
                      )}
                    </Link>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="titulo-certificados"
        className="flex flex-col gap-4"
      >
        <h2
          id="titulo-certificados"
          className="text-lg font-black tracking-[-0.02em]"
        >
          Certificados
        </h2>
        {certificados.length === 0 ? (
          <EstadoVazio titulo="Seu primeiro certificado está a um curso de distância">
            Cada curso concluído gera um certificado com selo digital. Concluir
            todos os cursos de uma jornada gera o certificado da jornada.
          </EstadoVazio>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {certificados.map(({ certificado, jornada, titulo }) => {
              return (
                <Card
                  asChild
                  key={certificado.id}
                  className="flex-row items-center gap-4 p-5 md:p-5"
                >
                  <li>
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-14 shrink-0 place-items-center rounded-redondo",
                        corDoPilar[jornada.pilar].preenchimento,
                      )}
                    >
                      <Award
                        className={cn(
                          "size-7",
                          corDoPilar[jornada.pilar].textoSobrePreenchimento,
                        )}
                      />
                    </span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <p className="text-sm font-bold text-muted-foreground">
                        {certificado.tipo === "curso"
                          ? "Certificado de curso"
                          : "Certificado de jornada"}
                      </p>
                      <p className="text-lg font-black tracking-[-0.02em]">
                        {titulo}
                      </p>
                      <p className="text-sm wrap-anywhere text-muted-foreground">
                        {formatarDataLonga(certificado.emitidoEm)} · Selo{" "}
                        {certificado.codigoSelo}
                      </p>
                      <LinkDoSelo codigoSelo={certificado.codigoSelo} />
                    </div>
                  </li>
                </Card>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="titulo-diario" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2
            id="titulo-diario"
            className="text-lg font-black tracking-[-0.02em]"
          >
            Diário de reflexões
          </h2>
          <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <Lock aria-hidden className="size-4" />
            Privado. A sua empresa nunca lê o que você escreve aqui.
          </p>
        </div>
        {reflexoesDoDiario.length === 0 ? (
          <EstadoVazio titulo="Seu diário ainda está em branco">
            Cada aula termina com uma pergunta para refletir. As suas respostas
            ficam guardadas aqui, só para você.
          </EstadoVazio>
        ) : (
          <ol className="flex flex-col gap-3">
            {reflexoesDoDiario.map(({ item: reflexao, curso, jornada }) => {
              return (
                <Card asChild key={reflexao.id} className="gap-3 p-5 md:p-6">
                  <li>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <span
                        aria-hidden
                        className={cn(
                          "size-2 rounded-redondo",
                          corDoPilar[jornada.pilar].preenchimento,
                        )}
                      />
                      <span className="font-bold">{curso.titulo}</span>
                      <span className="text-muted-foreground">
                        {formatarDataCurta(reflexao.enviadaEm)}
                      </span>
                    </div>
                    <p className="font-bold">{reflexao.pergunta}</p>
                    <p className="leitura text-corpo text-muted-foreground">
                      {reflexao.texto}
                    </p>
                  </li>
                </Card>
              );
            })}
          </ol>
        )}
        <CarregarMais {...diario} />
      </section>
    </div>
  );
}
