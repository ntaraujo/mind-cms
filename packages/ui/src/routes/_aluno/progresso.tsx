import { useState } from "react";
import { LinkDoSelo } from "@/componentes/certificado";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { Award, BookOpenCheck, Check, Clock, Lock, Target } from "lucide-react";

import { META_SEMANAL_MAXIMA, META_SEMANAL_MINIMA } from "@mind/contrato";
import type { MetaSemanal } from "@mind/contrato";

import { EstadoVazio } from "../../componentes/estados";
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
import { ToggleGroup, ToggleGroupItem } from "@/componentes/ui/toggle-group";
import { chamar } from "../../contrato/erros";
import { indexarCatalogo } from "../../lib/catalogo";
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
    const [progresso, catalogo] = await Promise.all([
      cliente.progresso.meu(),
      cliente.conteudo.catalogo(),
    ]);
    return { progresso, catalogo };
  },
  head: () => ({ meta: [{ title: "Meu progresso · Trilhas" }] }),
  pendingComponent: EsqueletoProgresso,
  component: TelaProgresso,
});

const diasDaSemana = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const opcoesMeta = Array.from(
  { length: META_SEMANAL_MAXIMA - META_SEMANAL_MINIMA + 1 },
  (_, indice) => META_SEMANAL_MINIMA + indice,
);

function AjustarMeta({ meta }: { meta: MetaSemanal }) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [escolha, setEscolha] = useState(String(meta.aulasPorSemana));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    const resultado = await chamar(
      cliente.progresso.definirMetaSemanal({ aulasPorSemana: Number(escolha) }),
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
        if (valor) setEscolha(String(meta.aulasPorSemana));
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
        <ToggleGroup
          type="single"
          aria-label="Aulas por semana"
          value={escolha}
          onValueChange={(valor) => {
            if (valor.length > 0) setEscolha(valor);
          }}
          variant="outline"
          size="lg"
          spacing={2}
          className="grid w-full grid-cols-4 sm:grid-cols-5"
        >
          {opcoesMeta.map((opcao) => (
            <ToggleGroupItem key={opcao} value={String(opcao)}>
              <span className="text-lg leading-none font-black">{opcao}</span>
              <span className="text-xs">{opcao === 1 ? "aula" : "aulas"}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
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
  const { progresso, catalogo } = Route.useLoaderData();
  const cursos = indexarCatalogo(catalogo.jornadas);
  const jornadas = new Map(
    catalogo.jornadas.map(({ jornada }) => [jornada.id, jornada]),
  );
  const meta = progresso.metaSemanal;
  const hoje = new Date();
  const chaveHoje = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  // Em andamento primeiro; os concluídos continuam na lista, com a marca.
  const concluido = (curso: { aulasConcluidas: number; totalAulas: number }) =>
    curso.aulasConcluidas >= curso.totalAulas;
  const seusCursos = [
    ...progresso.cursos.filter((curso) => !concluido(curso)),
    ...progresso.cursos.filter(concluido),
  ];
  const tituloCurso = (cursoId: string) => {
    const item = [...cursos.values()].find(({ curso }) => curso.id === cursoId);
    if (item === undefined)
      throw new Error(
        `Meu progresso citou o curso ${cursoId}, fora do catálogo`,
      );
    return item;
  };

  return (
    <div className="flex flex-col gap-12 pt-4 md:pt-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-titulo-2 md:text-titulo-1">
          Seu ritmo, sem placar<span className="text-coral">.</span>
        </h1>
        <p className="leitura text-corpo text-muted-foreground">
          O que você já fez, a meta que escolheu e o que escreveu pelo caminho.
        </p>
      </header>

      <Card asChild className="gap-4 p-5 md:p-6">
        <section aria-labelledby="titulo-meta">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-1">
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
            <AjustarMeta meta={meta} />
          </div>
          <ol
            className="flex max-w-md justify-between gap-1"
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
            {seusCursos.map((andamento) => {
              const { curso, jornada } = tituloCurso(andamento.cursoId);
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
        {progresso.certificados.length === 0 ? (
          <EstadoVazio titulo="Seu primeiro certificado está a um curso de distância">
            Cada curso concluído gera um certificado com selo digital. Concluir
            todos os cursos de uma jornada gera o certificado da jornada.
          </EstadoVazio>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {progresso.certificados.map((certificado) => {
              const jornada =
                certificado.tipo === "curso"
                  ? tituloCurso(certificado.cursoId).jornada
                  : jornadas.get(certificado.jornadaId);
              if (jornada === undefined) {
                throw new Error(
                  `Certificado ${certificado.id} cita uma jornada fora do catálogo`,
                );
              }
              const titulo =
                certificado.tipo === "curso"
                  ? tituloCurso(certificado.cursoId).curso.titulo
                  : `Jornada ${jornada.nome} · ${jornada.tema}`;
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
                      <p className="text-sm text-muted-foreground">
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
        {progresso.reflexoes.length === 0 ? (
          <EstadoVazio titulo="Seu diário ainda está em branco">
            Cada aula termina com uma pergunta para refletir. As suas respostas
            ficam guardadas aqui, só para você.
          </EstadoVazio>
        ) : (
          <ol className="flex flex-col gap-3">
            {progresso.reflexoes.map((reflexao) => {
              const { curso, jornada } = tituloCurso(reflexao.cursoId);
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
      </section>
    </div>
  );
}
