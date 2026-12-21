import { useState, type ReactNode } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  LoaderCircle,
  Ticket,
  MapPin,
  PlayCircle,
  Video,
  FileText,
} from "lucide-react";

import type { CursoId, EventoAoVivoId, ProgressoAula } from "@mind/contrato";
import { jornadaComEncontros, lerEncontrosDosCursos } from "@/lib/encontros";

import { PorQueEstouVendo } from "@/componentes/por-que";
import { Button } from "@/componentes/ui/button";
import { chamar } from "@/contrato/erros";

import { CartaoCurso, rotuloAvanco } from "../../componentes/curso";
import { EstadoVazio } from "../../componentes/estados";
import {
  BarraProgresso,
  EtiquetaJornada,
  corDoPilar,
} from "../../componentes/pilar";
import { buttonVariants } from "@/componentes/ui/button";
import {
  avancoDoCurso,
  indexarCatalogo,
  type CursoComJornada,
} from "../../lib/catalogo";
import { cn } from "@/lib/utils";
import {
  ehHoje,
  formatarDataCurta,
  formatarDiaEHora,
  formatarDuracao,
  formatarHora,
  diasAte,
  porcentagem,
} from "../../lib/formato";
import { Card } from "@/componentes/ui/card";

export const Route = createFileRoute("/_aluno/inicio")({
  loader: async ({ context: { cliente } }) => {
    const [inicio, catalogoSemEncontro, progresso, perfilInicial, encontros] =
      await Promise.all([
        cliente.recomendacao.inicio(),
        cliente.conteudo.catalogo(),
        cliente.progresso.meu(),
        cliente.recomendacao.perfilInicial(),
        lerEncontrosDosCursos(cliente),
      ]);
    const catalogo = {
      jornadas: catalogoSemEncontro.jornadas.map((item) =>
        jornadaComEncontros(item, encontros),
      ),
    };
    const ingresso =
      inicio.proximoEvento === null
        ? null
        : await chamar(
            cliente.eventosAoVivo.ingresso({
              eventoId: inicio.proximoEvento.evento.id,
            }),
          ).then((resultado) => {
            if (resultado.ok) return resultado.valor;
            // Sem presença confirmada, o Eventos ao vivo responde que não há ingresso.
            if (resultado.codigo === "NAO_ENCONTRADO") return null;
            throw new Error(resultado.mensagem);
          });
    const pedidoContinuar = inicio.continuar;
    const continuar =
      pedidoContinuar === null
        ? null
        : await Promise.all([
            cliente.conteudo.aula({ aulaId: pedidoContinuar.aulaId }),
            cliente.progresso.daAula({ aulaId: pedidoContinuar.aulaId }),
          ]).then(([aula, progressoAula]) => ({
            aula,
            progressoAula,
            origem: pedidoContinuar.origem,
          }));
    const lembrete =
      inicio.lembreteReflexao === null
        ? null
        : await cliente.conteudo.aula({
            aulaId: inicio.lembreteReflexao.aulaId,
          });
    return {
      inicio,
      catalogo,
      progresso,
      continuar,
      lembrete,
      perfilInicial,
      ingresso,
    };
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
  tamanho,
  children,
}: {
  rotulo: string;
  titulo: string;
  /** A coluna lateral do painel usa títulos menores. */
  tamanho: "principal" | "lateral";
  children: ReactNode;
}) {
  return (
    <section className="flex animate-revelar flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="rotulo">{rotulo}</p>
        <h2
          className={
            tamanho === "principal"
              ? "text-titulo-3 md:text-titulo-2"
              : "text-titulo-3"
          }
        >
          {titulo}
        </h2>
      </div>
      {children}
    </section>
  );
}

/** O prazo em destaque na faixa de obrigatórios: quanto falta, em dias. */
const textoDoPrazo = (dias: number): string => {
  if (dias < 0) return "Venceu";
  if (dias === 0) return "Vence hoje";
  if (dias === 1) return "Amanhã";
  return `${dias} dias`;
};

/**
 * Uma frase sobre o dia da pessoa, do mais urgente ao mais leve: prazo de
 * obrigatório, encontro hoje, aula em andamento. Sem nada disso, não há frase.
 */
const fraseDoDia = ({
  prazos,
  inicioEncontro,
  continuar,
}: {
  prazos: readonly string[];
  inicioEncontro: string | null;
  continuar: {
    titulo: string;
    duracaoMinutos: number;
    progresso: ProgressoAula;
  } | null;
}): string | null => {
  if (prazos.length > 0) {
    const dias = Math.min(...prazos.map(diasAte));
    const cursos =
      prazos.length === 1
        ? "1 curso obrigatório"
        : `${prazos.length} cursos obrigatórios`;
    const quando =
      dias < 0
        ? "com prazo vencido"
        : dias === 0
          ? "com prazo hoje"
          : dias === 1
            ? "com prazo amanhã"
            : `com prazo em ${dias} dias`;
    return `Você tem ${cursos} ${quando}.`;
  }
  if (inicioEncontro !== null && ehHoje(inicioEncontro)) {
    return `Hoje tem encontro às ${formatarHora(inicioEncontro)}.`;
  }
  if (continuar === null) return null;
  if (continuar.progresso.tipo === "video") {
    const minutos = Math.ceil(
      continuar.duracaoMinutos * (1 - continuar.progresso.fracaoAssistida),
    );
    if (minutos > 0) {
      return `Faltam ${formatarDuracao(minutos)} para terminar “${continuar.titulo}”.`;
    }
  }
  return `Você parou em “${continuar.titulo}”.`;
};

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
  const {
    inicio,
    catalogo,
    progresso,
    continuar,
    lembrete,
    perfilInicial,
    ingresso,
  } = Route.useLoaderData();
  const { perfil, cliente } = Route.useRouteContext();
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [erroPresenca, setErroPresenca] = useState<string | null>(null);
  const cursos = indexarCatalogo(catalogo.jornadas);
  const cursoDe = (cursoId: CursoId): CursoComJornada => {
    const item = cursos.get(cursoId);
    if (item === undefined)
      throw new Error(`O início citou o curso ${cursoId}, fora do catálogo`);
    return item;
  };
  const primeiroNome = perfil.nome.split(" ")[0];

  const confirmarPresenca = async (eventoId: EventoAoVivoId) => {
    setConfirmando(true);
    setErroPresenca(null);
    const resultado = await chamar(
      cliente.eventosAoVivo.inscrever({ eventoId }),
    );
    setConfirmando(false);
    if (!resultado.ok) {
      setErroPresenca(`Não conseguimos confirmar: ${resultado.mensagem}`);
      return;
    }
    await router.navigate({
      to: "/eventos/$eventoId/ingresso",
      params: { eventoId },
    });
  };
  const resumoJornadas = catalogo.jornadas
    .map(({ jornada, cursos: cursosDaJornada }) => ({
      jornada,
      concluidas: cursosDaJornada.reduce((soma, curso) => {
        // Curso que a pessoa não começou conta zero aulas concluídas.
        const avanco = avancoDoCurso(progresso, curso.id);
        return soma + (avanco === null ? 0 : avanco.concluidas);
      }, 0),
      total: cursosDaJornada.reduce(
        (soma, curso) => soma + curso.totalAulas,
        0,
      ),
    }))
    .filter(({ total }) => total > 0);
  const nadaEmAndamento =
    inicio.obrigatorios.length === 0 && continuar === null;
  const frase = fraseDoDia({
    prazos: inicio.obrigatorios.map((obrigatorio) => obrigatorio.prazo),
    inicioEncontro:
      inicio.proximoEvento === null ? null : inicio.proximoEvento.evento.inicio,
    continuar:
      continuar === null
        ? null
        : {
            titulo: continuar.aula.aula.titulo,
            duracaoMinutos: continuar.aula.aula.duracaoMinutos,
            progresso: continuar.progressoAula,
          },
  });

  const subtitulo =
    frase !== null
      ? frase
      : nadaEmAndamento
        ? inicio.recomendados.length > 0
          ? "Comece por uma das trilhas sugeridas abaixo. Uma aula por vez já conta."
          : "Escolha um curso no catálogo para começar. Uma aula por vez já conta."
        : null;

  return (
    <div className="flex flex-col gap-12 pt-4 md:pt-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-titulo-2 md:text-titulo-1">
          {saudacao(new Date())}, {primeiroNome}
          <span className="text-coral">.</span>
        </h1>
        {subtitulo === null ? null : (
          <p className="leitura text-corpo text-muted-foreground">
            {subtitulo}
          </p>
        )}
      </header>

      {perfilInicial.estado === "pendente" ? (
        <section className="flex animate-revelar flex-col gap-4 rounded-cartao bg-coral-8 p-6 md:flex-row md:items-center md:justify-between md:p-8">
          <div className="flex flex-col gap-2">
            <p className="rotulo">Opcional · 3 minutos</p>
            <h2 className="text-titulo-3">
              Conte um pouco de você para a gente sugerir uma trilha
            </h2>
            <p className="leitura text-sm text-muted-foreground">
              Cargo, objetivos e o tempo que você tem por semana. O check-in de
              bem-estar só entra se você consentir.
            </p>
          </div>
          <Link
            to="/perfil-inicial"
            className={buttonVariants({ variant: "default" })}
          >
            Responder o perfil
            <ArrowRight aria-hidden />
          </Link>
        </section>
      ) : null}

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] lg:grid-rows-[auto_auto_auto_1fr] lg:gap-x-10">
        <div className="min-w-0 empty:hidden lg:col-start-1 lg:row-start-1">
          {continuar === null ? null : (
            <Secao
              rotulo="Continuar"
              titulo="De onde você parou"
              tamanho="principal"
            >
              <article className="superficie-escura relative flex flex-col gap-3 overflow-hidden rounded-cartao bg-dark p-6 text-light md:p-8">
                <div className="absolute top-3 right-3 md:top-5 md:right-5">
                  <PorQueEstouVendo
                    forma="icone"
                    cliente={cliente}
                    itemId={`continuar:${continuar.aula.aula.id}`}
                    origem={continuar.origem}
                    assunto={`a aula ${continuar.aula.aula.titulo} para continuar`}
                  />
                </div>
                <div className="flex flex-col gap-3 pr-10">
                  <EtiquetaJornada
                    pilar={continuar.aula.curso.jornada.pilar}
                    nome={continuar.aula.curso.jornada.nome}
                    tema={continuar.aula.curso.jornada.tema}
                    className="w-fit bg-card"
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
                </div>
                <div className="flex flex-col gap-4 pt-2 md:flex-row md:items-center md:gap-6">
                  {continuar.progressoAula.tipo === "video" ? (
                    <BarraProgresso
                      fracao={continuar.progressoAula.fracaoAssistida}
                      pilar={continuar.aula.curso.jornada.pilar}
                      rotulo="Quanto do vídeo você já assistiu"
                      className="flex-1 bg-cinza-300 outline-cinza-200 *:data-[slot=progress-indicator]:border-cinza-300 *:data-[slot=progress-indicator]:bg-light"
                    />
                  ) : null}
                  <Link
                    to="/aulas/$aulaId"
                    params={{ aulaId: continuar.aula.aula.id }}
                    className={cn(
                      buttonVariants({ variant: "secondary" }),
                      "w-full md:ml-auto md:w-auto",
                    )}
                  >
                    <PlayCircle aria-hidden />
                    Continuar aula
                  </Link>
                </div>
              </article>
            </Secao>
          )}
        </div>
        <div className="min-w-0 empty:hidden lg:col-start-1 lg:row-start-2">
          {inicio.obrigatorios.length > 0 ? (
            <Secao
              rotulo="Da sua empresa"
              titulo="Obrigatórios com prazo"
              tamanho="principal"
            >
              <ul className="flex flex-col gap-3">
                {inicio.obrigatorios.map((obrigatorio) => {
                  const { curso, jornada } = cursoDe(obrigatorio.cursoId);
                  const dias = diasAte(obrigatorio.prazo);
                  const perto = dias <= 14;
                  return (
                    <li key={obrigatorio.cursoId}>
                      <Card
                        asChild
                        className="group relative flex-col gap-4 p-4 transition-transform duration-200 ease-mind focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-dark hover:-translate-y-0.5 md:flex-row md:items-center md:gap-6 md:p-5"
                      >
                        <article>
                          <div
                            className={cn(
                              "flex shrink-0 flex-col justify-center gap-0.5 rounded-quadro px-4 py-3 md:w-44",
                              perto ? "bg-amarelo" : "bg-cinza-50",
                            )}
                          >
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.04em] uppercase">
                              <CalendarDays aria-hidden className="size-3.5" />
                              Prazo
                            </span>
                            <span className="text-titulo-3">
                              {textoDoPrazo(dias)}
                            </span>
                            <span className="text-sm text-muted-foreground">
                              {dias < 0 ? "venceu em" : "até"}{" "}
                              {formatarDataCurta(obrigatorio.prazo)}
                            </span>
                          </div>
                          <div className="flex min-w-0 flex-1 flex-col gap-2">
                            <EtiquetaJornada
                              pilar={jornada.pilar}
                              nome={jornada.nome}
                              tema={jornada.tema}
                              className="w-fit"
                            />
                            <h3 className="text-titulo-3">
                              <Link
                                to="/cursos/$cursoId"
                                params={{ cursoId: curso.id }}
                                className="outline-none after:absolute after:inset-0 after:content-['']"
                              >
                                {curso.titulo}
                              </Link>
                            </h3>
                            {obrigatorio.origem.textoVisivel === null ? null : (
                              <p className="text-sm text-muted-foreground">
                                {obrigatorio.origem.textoVisivel}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-3 md:flex-col md:items-end">
                            <span className="text-sm font-bold">
                              {rotuloAvanco(avancoDoCurso(progresso, curso.id))}
                            </span>
                            <PorQueEstouVendo
                              forma="icone"
                              cliente={cliente}
                              itemId={`obrigatorio:${obrigatorio.cursoId}`}
                              origem={obrigatorio.origem}
                              assunto={`o curso ${curso.titulo} como obrigatório`}
                            />
                          </div>
                        </article>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </Secao>
          ) : null}
        </div>
        <aside className="flex min-w-0 flex-col gap-10 lg:col-start-2 lg:row-span-4 lg:row-start-1">
          {resumoJornadas.length === 0 ? null : (
            <Secao rotulo="Seu avanço" titulo="Por jornada" tamanho="lateral">
              <Card className="gap-4 p-5">
                <ul className="flex flex-col gap-4">
                  {resumoJornadas.map(({ jornada, concluidas, total }) => (
                    <li key={jornada.id} className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-3">
                        <EtiquetaJornada
                          pilar={jornada.pilar}
                          nome={jornada.nome}
                          tema={jornada.tema}
                        />
                        <span className="text-sm font-bold">
                          {concluidas} de {total} aulas
                        </span>
                      </div>
                      <BarraProgresso
                        fracao={concluidas / total}
                        pilar={jornada.pilar}
                        rotulo={`Aulas concluídas na jornada ${jornada.nome}`}
                      />
                    </li>
                  ))}
                </ul>
                <Link
                  to="/progresso"
                  className="inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-bold underline underline-offset-4"
                >
                  Ver o progresso completo
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              </Card>
            </Secao>
          )}
          {inicio.proximoEvento === null ? null : (
            <Secao rotulo="Ao vivo" titulo="Próximo encontro" tamanho="lateral">
              {(() => {
                const { evento } = inicio.proximoEvento;
                const jornada = catalogo.jornadas.find(
                  (item) => item.jornada.id === evento.jornadaId,
                )?.jornada;
                return (
                  <Card asChild className="gap-4 p-5">
                    <article>
                      {ehHoje(evento.inicio) ? (
                        <div
                          className={cn(
                            "flex size-20 shrink-0 flex-col items-center justify-center gap-1 rounded-quadro",
                            jornada === undefined
                              ? "bg-dark text-light"
                              : cn(
                                  corDoPilar[jornada.pilar].preenchimento,
                                  corDoPilar[jornada.pilar]
                                    .textoSobrePreenchimento,
                                ),
                          )}
                        >
                          <span className="text-xl leading-none font-black tracking-[-0.03em]">
                            Hoje
                          </span>
                          <span className="text-sm font-bold">
                            {formatarHora(evento.inicio)}
                          </span>
                        </div>
                      ) : (
                        <div
                          className={cn(
                            "flex size-20 shrink-0 flex-col items-center justify-center rounded-quadro",
                            jornada === undefined
                              ? "bg-cinza-50"
                              : corDoPilar[jornada.pilar].tom16,
                          )}
                        >
                          <span className="text-xs font-bold uppercase">
                            {new Intl.DateTimeFormat("pt-BR", {
                              month: "short",
                            })
                              .format(new Date(evento.inicio))
                              .replace(".", "")}
                          </span>
                          <span className="text-[2rem] leading-none font-black">
                            {new Date(evento.inicio).getDate()}
                          </span>
                        </div>
                      )}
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
                        <div className="flex flex-wrap items-center gap-3 pt-2">
                          {ingresso === null ? (
                            <Button
                              onClick={() => void confirmarPresenca(evento.id)}
                              disabled={confirmando}
                            >
                              {confirmando ? (
                                <LoaderCircle
                                  aria-hidden
                                  className="animate-spin"
                                />
                              ) : (
                                <CalendarCheck aria-hidden />
                              )}
                              Confirmar presença
                            </Button>
                          ) : (
                            <Link
                              to="/eventos/$eventoId/ingresso"
                              params={{ eventoId: evento.id }}
                              className={buttonVariants({ variant: "default" })}
                            >
                              <Ticket aria-hidden />
                              Ver ingresso
                            </Link>
                          )}
                          <Link
                            to="/eventos/$eventoId"
                            params={{ eventoId: evento.id }}
                            className={buttonVariants({ variant: "outline" })}
                          >
                            Ver sessões
                          </Link>
                          <PorQueEstouVendo
                            forma="icone"
                            cliente={cliente}
                            itemId={`evento:${evento.id}`}
                            origem={inicio.proximoEvento.origem}
                            assunto="este encontro"
                          />
                        </div>
                        {erroPresenca === null ? null : (
                          <p
                            role="alert"
                            className="text-sm font-bold text-destructive"
                          >
                            {erroPresenca}
                          </p>
                        )}
                      </div>
                    </article>
                  </Card>
                );
              })()}
            </Secao>
          )}

          {inicio.lembreteReflexao === null || lembrete === null ? null : (
            <Secao
              rotulo="Reflexão"
              titulo="Conseguiu aplicar?"
              tamanho="lateral"
            >
              <article className="flex flex-col gap-4 rounded-cartao bg-amarelo p-5">
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-bold">
                    Na aula “{lembrete.aula.titulo}” você combinou:
                  </p>
                  <p className="text-titulo-3">
                    {inicio.lembreteReflexao.acao}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Escreva no seu diário o que mudou desde então. Só você lê.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    to="/aulas/$aulaId"
                    params={{ aulaId: inicio.lembreteReflexao.aulaId }}
                    hash="refletir"
                    className={buttonVariants({ variant: "default" })}
                  >
                    Refletir agora
                    <ArrowRight aria-hidden />
                  </Link>
                  <PorQueEstouVendo
                    forma="icone"
                    cliente={cliente}
                    itemId={`lembrete:${inicio.lembreteReflexao.aulaId}`}
                    origem={inicio.lembreteReflexao.origem}
                    assunto={`o lembrete de reflexão da aula ${lembrete.aula.titulo}`}
                  />
                </div>
              </article>
            </Secao>
          )}
        </aside>
        <div className="min-w-0 lg:col-start-1 lg:row-start-3">
          <Secao rotulo="Para você" titulo="Recomendado" tamanho="principal">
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
              <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-4">
                {inicio.recomendados.map((recomendado) => {
                  const { curso, jornada } = cursoDe(recomendado.cursoId);
                  return (
                    <li key={recomendado.cursoId} className="flex">
                      <CartaoCurso
                        curso={curso}
                        jornada={jornada}
                        avanco={avancoDoCurso(progresso, curso.id)}
                        className="flex-1"
                      >
                        <div className="flex items-start gap-2 rounded-quadro bg-cinza-50 p-3">
                          <p className="flex-1 text-sm">
                            <span className="font-bold">Por que este? </span>
                            {recomendado.motivo}
                          </p>
                          <div className="-my-2 -mr-2">
                            <PorQueEstouVendo
                              forma="icone"
                              cliente={cliente}
                              itemId={`recomendado:${recomendado.cursoId}`}
                              origem={recomendado.origem}
                              assunto={`a recomendação de ${curso.titulo}`}
                            />
                          </div>
                        </div>
                      </CartaoCurso>
                    </li>
                  );
                })}
              </ul>
            )}
          </Secao>
        </div>
      </div>
    </div>
  );
}
