import { useState } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { Dialog, ToggleGroup } from "radix-ui";
import { Award, BookOpenCheck, Clock, Lock, Target, X } from "lucide-react";

import type { MetaSemanal } from "@mind/contrato";

import { EstadoVazio } from "../../componentes/estados";
import {
  BarraProgresso,
  EtiquetaJornada,
  corDoPilar,
} from "../../componentes/pilar";
import { Botao, estiloBotao } from "../../componentes/ui/botao";
import { chamar } from "../../contrato/erros";
import { indexarCatalogo } from "../../lib/catalogo";
import { cn } from "../../lib/cn";
import {
  formatarDataCurta,
  formatarDataLonga,
  formatarDuracao,
  plural,
} from "../../lib/formato";

export const Route = createFileRoute("/_aluno/progresso")({
  loader: async ({ context: { cliente } }) => {
    const [progresso, catalogo] = await Promise.all([
      cliente.progresso.meu(),
      cliente.conteudo.catalogo(),
    ]);
    return { progresso, catalogo };
  },
  head: () => ({ meta: [{ title: "Meu progresso · Trilhas" }] }),
  component: TelaProgresso,
});

const diasDaSemana = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const opcoesMeta = [1, 2, 3, 4, 5, 7];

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
    <Dialog.Root
      open={aberto}
      onOpenChange={(valor) => {
        setAberto(valor);
        if (valor) setEscolha(String(meta.aulasPorSemana));
      }}
    >
      <Dialog.Trigger
        className={estiloBotao({ variante: "secundario", tamanho: "compacto" })}
      >
        {meta.origem === "padrao" ? "Escolher minha meta" : "Ajustar meta"}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-cinza-300 opacity-60" />
        <Dialog.Content className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md animate-revelar flex-col gap-5 rounded-cartao bg-light p-6 shadow-flutuante md:top-1/2 md:bottom-auto md:-translate-y-1/2">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Dialog.Title className="text-titulo-3">
                Quantas aulas por semana?
              </Dialog.Title>
              <Dialog.Description className="text-sm text-cinza-300">
                Escolha um ritmo que caiba na sua semana. A meta recomeça toda
                segunda e faltar um dia não zera nada.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Botao variante="fantasma" tamanho="icone" aria-label="Fechar">
                <X aria-hidden />
              </Botao>
            </Dialog.Close>
          </div>
          <ToggleGroup.Root
            type="single"
            aria-label="Aulas por semana"
            value={escolha}
            onValueChange={(valor) => {
              if (valor.length > 0) setEscolha(valor);
            }}
            className="grid grid-cols-3 gap-2"
          >
            {opcoesMeta.map((opcao) => (
              <ToggleGroup.Item
                key={opcao}
                value={String(opcao)}
                className="flex h-14 cursor-pointer flex-col items-center justify-center rounded-quadro border border-cinza-100 font-bold transition-colors hover:border-cinza-200 data-[state=on]:border-dark data-[state=on]:bg-dark data-[state=on]:text-light"
              >
                <span className="text-lg leading-none font-black">{opcao}</span>
                <span className="text-xs">
                  {opcao === 1 ? "aula" : "aulas"}
                </span>
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
          {erro === null ? null : (
            <p role="alert" className="text-sm font-bold text-coral-escuro">
              {erro}
            </p>
          )}
          <Botao onClick={salvar} disabled={salvando}>
            Salvar meta
          </Botao>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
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
    <div className="flex flex-col gap-3 rounded-cartao bg-light p-5">
      <Icone aria-hidden className="size-5 text-cinza-300" />
      <p className="flex flex-col gap-1">
        <span className="text-[2rem] leading-none font-black tracking-[-0.04em] md:text-numero">
          {valor}
        </span>
        <span className="text-sm font-bold text-cinza-300">{rotulo}</span>
      </p>
    </div>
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
  const emAndamento = progresso.cursos.filter(
    (curso) => curso.aulasConcluidas < curso.totalAulas,
  );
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
        <p className="rotulo">Meu progresso</p>
        <h1 className="text-titulo-2 md:text-titulo-1">
          Seu ritmo, sem placar
        </h1>
        <p className="leitura text-corpo text-cinza-300">
          O que você já fez, a meta que escolheu e o que escreveu pelo caminho.
          Só você vê esta página.
        </p>
      </header>

      <section
        aria-labelledby="titulo-meta"
        className="flex flex-col gap-5 rounded-cartao bg-light p-6 md:p-8"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex flex-col gap-1">
            <p className="rotulo">Meta semanal</p>
            <h2 id="titulo-meta" className="text-titulo-3 md:text-[1.75rem]">
              {meta.semana.aulasConcluidas} de{" "}
              {plural(meta.aulasPorSemana, "aula", "aulas")} nesta semana
            </h2>
            <p className="text-sm text-cinza-300">
              {meta.origem === "padrao"
                ? "Esta é uma sugestão inicial. Escolha o ritmo que faz sentido para você."
                : meta.semana.aulasConcluidas >= meta.aulasPorSemana
                  ? "Meta da semana cumprida. O que vier agora é bônus."
                  : "A semana recomeça na segunda. Faltar um dia não zera nada."}
            </p>
          </div>
          <AjustarMeta meta={meta} />
        </div>
        <BarraProgresso
          fracao={meta.semana.aulasConcluidas / meta.aulasPorSemana}
          pilar="flow"
          rotulo="Progresso na meta semanal"
          className="h-3"
        />
        <ol
          className="grid grid-cols-7 gap-2"
          aria-label="Aulas concluídas por dia"
        >
          {meta.semana.dias.map((dia, indice) => (
            <li key={dia.data} className="flex flex-col items-center gap-2">
              <span
                className={cn(
                  "grid size-10 place-items-center rounded-redondo text-sm font-black md:size-12",
                  dia.aulasConcluidas > 0
                    ? "bg-coral text-dark"
                    : "bg-cinza-50 text-cinza-300",
                  dia.data === chaveHoje &&
                    "outline-2 outline-offset-2 outline-dark",
                )}
              >
                {dia.aulasConcluidas > 0 ? dia.aulasConcluidas : ""}
              </span>
              <span
                className={cn(
                  "text-xs font-bold",
                  dia.data === chaveHoje ? "text-dark" : "text-cinza-300",
                )}
              >
                {diasDaSemana[indice]}
              </span>
              <span className="sr-only">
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

      <section
        aria-label="Números"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <Numero
          valor={String(progresso.totais.aulasConcluidas)}
          rotulo="aulas concluídas"
          Icone={BookOpenCheck}
        />
        <Numero
          valor={formatarDuracao(progresso.totais.minutosEstudados)}
          rotulo="de estudo"
          Icone={Clock}
        />
        <Numero
          valor={String(progresso.totais.cursosConcluidos)}
          rotulo="cursos concluídos"
          Icone={Target}
        />
        <Numero
          valor={String(progresso.certificados.length)}
          rotulo="certificados"
          Icone={Award}
        />
      </section>

      <section
        aria-labelledby="titulo-andamento"
        className="flex flex-col gap-4"
      >
        <h2 id="titulo-andamento" className="text-titulo-3 md:text-[1.5rem]">
          Cursos em andamento
        </h2>
        {emAndamento.length === 0 ? (
          <EstadoVazio
            titulo="Nenhum curso em andamento"
            acao={
              <Link to="/catalogo" className={estiloBotao()}>
                Escolher um curso
              </Link>
            }
          >
            Quando você começar um curso, ele aparece aqui com o quanto falta.
          </EstadoVazio>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {emAndamento.map((andamento) => {
              const { curso, jornada } = tituloCurso(andamento.cursoId);
              return (
                <li key={andamento.cursoId}>
                  <Link
                    to="/cursos/$cursoId"
                    params={{ cursoId: curso.id }}
                    className="flex flex-col gap-3 rounded-cartao bg-light p-5 transition-transform duration-200 ease-mind hover:-translate-y-0.5"
                  >
                    <EtiquetaJornada
                      pilar={jornada.pilar}
                      nome={jornada.nome}
                      tema={jornada.tema}
                      className="w-fit"
                    />
                    <span className="text-titulo-3">{curso.titulo}</span>
                    <BarraProgresso
                      fracao={andamento.aulasConcluidas / andamento.totalAulas}
                      pilar={jornada.pilar}
                      rotulo={`Progresso em ${curso.titulo}`}
                    />
                    <span className="text-sm font-bold">
                      {andamento.aulasConcluidas} de{" "}
                      {plural(andamento.totalAulas, "aula", "aulas")}
                    </span>
                  </Link>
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
        <h2 id="titulo-certificados" className="text-titulo-3 md:text-[1.5rem]">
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
                <li
                  key={certificado.id}
                  className="flex items-center gap-4 rounded-cartao bg-light p-5"
                >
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
                    <p className="text-sm font-bold text-cinza-300">
                      {certificado.tipo === "curso"
                        ? "Certificado de curso"
                        : "Certificado de jornada"}
                    </p>
                    <p className="text-titulo-3">{titulo}</p>
                    <p className="text-sm text-cinza-300">
                      {formatarDataLonga(certificado.emitidoEm)} · Selo{" "}
                      {certificado.codigoSelo}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="titulo-diario" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="titulo-diario" className="text-titulo-3 md:text-[1.5rem]">
            Diário de reflexões
          </h2>
          <p className="inline-flex items-center gap-2 text-sm text-cinza-300">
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
                <li
                  key={reflexao.id}
                  className="flex flex-col gap-3 rounded-cartao bg-light p-5 md:p-6"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span
                      aria-hidden
                      className={cn(
                        "size-2 rounded-redondo",
                        corDoPilar[jornada.pilar].preenchimento,
                      )}
                    />
                    <span className="font-bold">{curso.titulo}</span>
                    <span className="text-cinza-300">
                      {formatarDataCurta(reflexao.enviadaEm)}
                    </span>
                  </div>
                  <p className="font-bold">{reflexao.pergunta}</p>
                  <p className="leitura text-corpo text-cinza-300">
                    {reflexao.texto}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
