import type { ReactNode } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarDays,
  MapPin,
  PlayCircle,
  Video,
  FileText,
} from "lucide-react";

import type { CursoId, ProgressoAula } from "@mind/contrato";

import { CartaoCurso } from "../../componentes/curso";
import { EstadoVazio } from "../../componentes/estados";
import {
  BarraProgresso,
  EtiquetaJornada,
  corDoPilar,
} from "../../componentes/pilar";
import { buttonVariants } from "@/componentes/ui/button";
import {
  indexarAvanco,
  indexarCatalogo,
  type CursoComJornada,
} from "../../lib/catalogo";
import { cn } from "@/lib/utils";
import {
  formatarDiaEHora,
  formatarDuracao,
  formatarPrazo,
  diasAte,
  porcentagem,
} from "../../lib/formato";
import { Card } from "@/componentes/ui/card";

export const Route = createFileRoute("/_aluno/inicio")({
  loader: async ({ context: { cliente } }) => {
    const [inicio, catalogo, progresso] = await Promise.all([
      cliente.recomendacao.inicio(),
      cliente.conteudo.catalogo(),
      cliente.progresso.meu(),
    ]);
    const continuar =
      inicio.continuar === null
        ? null
        : await Promise.all([
            cliente.conteudo.aula({ aulaId: inicio.continuar.aulaId }),
            cliente.progresso.daAula({ aulaId: inicio.continuar.aulaId }),
          ]).then(([aula, progressoAula]) => ({ aula, progressoAula }));
    const lembrete =
      inicio.lembreteReflexao === null
        ? null
        : await cliente.conteudo.aula({
            aulaId: inicio.lembreteReflexao.aulaId,
          });
    return { inicio, catalogo, progresso, continuar, lembrete };
  },
  head: () => ({ meta: [{ title: "Início · Trilhas" }] }),
  component: TelaInicio,
});

const saudacao = (agora: Date) => {
  const hora = agora.getHours();
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
};

function Secao({
  rotulo,
  titulo,
  children,
}: {
  rotulo: string;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section className="flex animate-revelar flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="rotulo">{rotulo}</p>
        <h2 className="text-titulo-3 md:text-titulo-2">{titulo}</h2>
      </div>
      {children}
    </section>
  );
}

const textoAndamento = (progresso: ProgressoAula): string => {
  switch (progresso.tipo) {
    case "texto":
      return "Leitura em andamento";
    case "video":
      return `${porcentagem(progresso.fracaoAssistida)} assistido`;
    case "ao_vivo":
      return "Aula ao vivo";
  }
};

function TelaInicio() {
  const { inicio, catalogo, progresso, continuar, lembrete } =
    Route.useLoaderData();
  const { perfil } = Route.useRouteContext();
  const cursos = indexarCatalogo(catalogo.jornadas);
  const avanco = indexarAvanco(progresso);
  const cursoDe = (cursoId: CursoId): CursoComJornada => {
    const item = cursos.get(cursoId);
    if (item === undefined)
      throw new Error(`O início citou o curso ${cursoId}, fora do catálogo`);
    return item;
  };
  const primeiroNome = perfil.nome.split(" ")[0];
  const nadaEmAndamento =
    inicio.obrigatorios.length === 0 && continuar === null;

  return (
    <div className="flex flex-col gap-12 pt-4 md:pt-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-titulo-2 md:text-titulo-1">
          {saudacao(new Date())}, {primeiroNome}
          <span className="text-coral">.</span>
        </h1>
        <p className="leitura text-corpo text-muted-foreground">
          {!nadaEmAndamento
            ? "Aqui está o que vem a seguir, na ordem em que faz mais sentido."
            : inicio.recomendados.length > 0
              ? "Comece por uma das trilhas sugeridas abaixo. Uma aula por vez já conta."
              : "Escolha um curso no catálogo para começar. Uma aula por vez já conta."}
        </p>
      </header>

      {inicio.obrigatorios.length > 0 ? (
        <Secao rotulo="Da sua empresa" titulo="Obrigatórios com prazo">
          <ul className="grid gap-4 md:grid-cols-2">
            {inicio.obrigatorios.map((obrigatorio) => {
              const { curso, jornada } = cursoDe(obrigatorio.cursoId);
              const perto = diasAte(obrigatorio.prazo) <= 14;
              return (
                <li key={obrigatorio.cursoId} className="flex">
                  <CartaoCurso
                    curso={curso}
                    jornada={jornada}
                    avanco={avanco.get(curso.id) ?? null}
                    className="flex-1"
                  >
                    <p
                      className={cn(
                        "inline-flex w-fit items-center gap-2 rounded-pilula px-3 py-1 text-sm font-bold",
                        perto ? "bg-amarelo" : "bg-cinza-50",
                      )}
                    >
                      <CalendarDays aria-hidden className="size-4" />
                      {formatarPrazo(obrigatorio.prazo)}
                    </p>
                    {obrigatorio.origem.textoVisivel === null ? null : (
                      <p className="text-sm text-muted-foreground">
                        {obrigatorio.origem.textoVisivel}
                      </p>
                    )}
                  </CartaoCurso>
                </li>
              );
            })}
          </ul>
        </Secao>
      ) : null}

      {continuar === null ? null : (
        <Secao rotulo="Continuar" titulo="De onde você parou">
          <article className="superficie-escura relative flex flex-col gap-6 overflow-hidden rounded-cartao bg-dark p-6 text-light md:flex-row md:items-end md:justify-between md:p-8">
            <div className="flex flex-col gap-3">
              <EtiquetaJornada
                pilar={continuar.aula.curso.jornada.pilar}
                nome={continuar.aula.curso.jornada.nome}
                tema={continuar.aula.curso.jornada.tema}
                className="bg-card"
              />
              <p className="text-sm text-cinza-100">
                {continuar.aula.curso.titulo} · Módulo{" "}
                {continuar.aula.modulo.posicao}
              </p>
              <h3 className="text-titulo-3 md:text-titulo-2">
                {continuar.aula.aula.titulo}
              </h3>
              <p className="flex items-center gap-2 text-sm text-cinza-100">
                {continuar.aula.aula.tipo === "texto" ? (
                  <FileText aria-hidden className="size-4" />
                ) : (
                  <Video aria-hidden className="size-4" />
                )}
                {formatarDuracao(continuar.aula.aula.duracaoMinutos)} ·{" "}
                {textoAndamento(continuar.progressoAula)}
              </p>
              {continuar.progressoAula.tipo === "video" ? (
                <BarraProgresso
                  fracao={continuar.progressoAula.fracaoAssistida}
                  pilar={continuar.aula.curso.jornada.pilar}
                  rotulo="Quanto do vídeo você já assistiu"
                  className="max-w-sm bg-cinza-300 outline-cinza-200 *:data-[slot=progress-indicator]:border-cinza-300 *:data-[slot=progress-indicator]:bg-light"
                />
              ) : null}
            </div>
            <Link
              to="/aulas/$aulaId"
              params={{ aulaId: continuar.aula.aula.id }}
              className={buttonVariants({ variant: "secondary" })}
            >
              <PlayCircle aria-hidden />
              Continuar aula
            </Link>
          </article>
        </Secao>
      )}

      {inicio.proximoEvento === null ? null : (
        <Secao rotulo="Ao vivo" titulo="Próximo encontro">
          {(() => {
            const { evento } = inicio.proximoEvento;
            const jornada = catalogo.jornadas.find(
              (item) => item.jornada.id === evento.jornadaId,
            )?.jornada;
            return (
              <Card
                asChild
                className="gap-4 p-6 md:flex-row md:items-center md:gap-8"
              >
                <article>
                  <div
                    className={cn(
                      "flex size-20 shrink-0 flex-col items-center justify-center rounded-quadro",
                      jornada === undefined
                        ? "bg-cinza-50"
                        : corDoPilar[jornada.pilar].tom16,
                    )}
                  >
                    <span className="text-xs font-bold uppercase">
                      {new Intl.DateTimeFormat("pt-BR", { month: "short" })
                        .format(new Date(evento.inicio))
                        .replace(".", "")}
                    </span>
                    <span className="text-[2rem] leading-none font-black">
                      {new Date(evento.inicio).getDate()}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {jornada === undefined ? null : (
                      <EtiquetaJornada
                        pilar={jornada.pilar}
                        nome={jornada.nome}
                        tema={jornada.tema}
                        className="w-fit"
                      />
                    )}
                    <h3 className="text-titulo-3">{evento.titulo}</h3>
                    <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 first-letter:uppercase">
                        <CalendarDays aria-hidden className="size-4" />
                        {formatarDiaEHora(evento.inicio)} ·{" "}
                        {formatarDuracao(evento.duracaoMinutos)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin aria-hidden className="size-4" />
                        {evento.modalidade === "online"
                          ? "Online"
                          : evento.modalidade === "presencial"
                            ? "Presencial"
                            : "Híbrido"}{" "}
                        · {evento.local}
                      </span>
                    </p>
                  </div>
                </article>
              </Card>
            );
          })()}
        </Secao>
      )}

      {inicio.lembreteReflexao === null || lembrete === null ? null : (
        <Secao rotulo="Reflexão" titulo="Conseguiu aplicar?">
          <article className="flex flex-col gap-4 rounded-cartao bg-amarelo p-6 md:flex-row md:items-center md:justify-between md:p-8">
            <div className="flex flex-col gap-2">
              <p className="text-sm font-bold">
                Na aula “{lembrete.aula.titulo}” você combinou:
              </p>
              <p className="text-titulo-3">{inicio.lembreteReflexao.acao}</p>
              <p className="text-sm text-muted-foreground">
                Escreva no seu diário o que mudou desde então. Só você lê.
              </p>
            </div>
            <Link
              to="/aulas/$aulaId"
              params={{ aulaId: inicio.lembreteReflexao.aulaId }}
              hash="refletir"
              className={buttonVariants({ variant: "default" })}
            >
              Refletir agora
              <ArrowRight aria-hidden />
            </Link>
          </article>
        </Secao>
      )}

      <Secao rotulo="Para você" titulo="Recomendado">
        {inicio.recomendados.length === 0 ? (
          <EstadoVazio
            titulo={
              progresso.cursos.length > 0
                ? "Você já começou tudo o que recomendamos"
                : "Ainda não temos recomendações para você"
            }
            acao={
              <Link
                to="/catalogo"
                className={buttonVariants({ variant: "outline" })}
              >
                Ver o catálogo
              </Link>
            }
          >
            {progresso.cursos.length > 0
              ? "Continue as trilhas em andamento ou explore o catálogo completo."
              : "Explore o catálogo para começar; as sugestões aparecem conforme você avança."}
          </EstadoVazio>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {inicio.recomendados.map((recomendado) => {
              const { curso, jornada } = cursoDe(recomendado.cursoId);
              return (
                <li key={recomendado.cursoId} className="flex">
                  <CartaoCurso
                    curso={curso}
                    jornada={jornada}
                    avanco={avanco.get(curso.id) ?? null}
                    className="flex-1"
                  >
                    <p className="rounded-quadro bg-cinza-50 p-3 text-sm">
                      <span className="font-bold">Por que este? </span>
                      {recomendado.motivo}
                    </p>
                  </CartaoCurso>
                </li>
              );
            })}
          </ul>
        )}
      </Secao>
    </div>
  );
}
