import { useState, type ReactNode } from "react";
import {
  Link,
  createFileRoute,
  redirect,
  useRouter,
} from "@tanstack/react-router";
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

import type { EventoAoVivoId, Pilar, ProgressoAula } from "@mind/contrato";
import { jornadaComEncontros, lerEncontrosDosCursos } from "@/lib/encontros";

import { PorQueEstouVendo } from "@/componentes/por-que";
import { Button } from "@/componentes/ui/button";
import { chamar } from "@/contrato/erros";
import { comPrazo } from "@/lib/prazo";

import { rotuloAvanco } from "../../componentes/curso";
import { EstadoVazio, TelaErro } from "../../componentes/estados";
import { BarraProgresso, corDoPilar } from "../../componentes/pilar";
import { buttonVariants } from "@/componentes/ui/button";
import { avancoDoCurso, juntarAoCatalogo } from "../../lib/catalogo";
import { cn } from "@/lib/utils";
import {
  ehHoje,
  formatarDataCurta,
  formatarDataLonga,
  formatarDiaEHora,
  formatarDuracao,
  formatarHora,
  diasAte,
  porcentagem,
} from "../../lib/formato";
import { Card } from "@/componentes/ui/card";
import { perfilInicialFoiPulado } from "@/lib/perfil-inicial-pulado";
import { EsqueletoInicio } from "@/componentes/esqueletos";
import { resultadoDe } from "@/lib/operacao-tela";

export const Route = createFileRoute("/_aluno/inicio")({
  loader: async ({ context: { cliente, acesso }, parentMatchPromise }) => {
    // Sem a sessão, o layout do aluno mostra a falha no lugar desta tela.
    if (!acesso.ok) return { ok: false, erro: acesso.erro } as const;
    // O perfil do menu é lido pelo layout ao entrar nas telas do aluno.
    const { loaderData: perfilDoLayout } = await parentMatchPromise;
    if (perfilDoLayout === undefined || !perfilDoLayout.ok)
      return {
        ok: false,
        erro:
          perfilDoLayout === undefined
            ? new Error("O perfil do layout do aluno não foi carregado")
            : perfilDoLayout.erro,
      } as const;
    const perfil = perfilDoLayout.valor;
    const { sessao } = acesso;
    // A falha de qualquer leitura chega à tela como valor, com a causa.
    const leitura = await resultadoDe(() =>
      Promise.all([
        comPrazo(40_000, "Prazo excedido ao carregar recomendações", (signal) =>
          cliente.recomendacao.inicio(undefined, { signal }),
        ),
        comPrazo(40_000, "Prazo excedido ao carregar o catálogo", (signal) =>
          cliente.conteudo.catalogo(undefined, { signal }),
        ),
        comPrazo(40_000, "Prazo excedido ao carregar o progresso", (signal) =>
          cliente.progresso.meu(undefined, { signal }),
        ),
        comPrazo(40_000, "Prazo excedido ao carregar o perfil", (signal) =>
          cliente.recomendacao.perfilInicial(undefined, { signal }),
        ),
        lerEncontrosDosCursos(cliente),
        comPrazo(40_000, "Prazo excedido ao carregar o check-in", (signal) =>
          cliente.bemEstar.questionarioAtivo(undefined, { signal }),
        ),
      ]),
    );
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    const [
      inicio,
      catalogoSemEncontro,
      progresso,
      perfilInicial,
      encontros,
      checkin,
    ] = leitura.valor;
    // Com o perfil pendente, a primeira parada é ele, em tela cheia, até a
    // pessoa responder ou pular neste navegador.
    if (
      perfilInicial.estado === "pendente" &&
      !perfilInicialFoiPulado(sessao.usuarioId)
    ) {
      throw redirect({ to: "/perfil-inicial" });
    }
    const catalogo = {
      jornadas: catalogoSemEncontro.jornadas.map((item) =>
        jornadaComEncontros(item, encontros),
      ),
    };
    const { proximoEvento } = inicio;
    const leituraIngresso =
      proximoEvento === null
        ? null
        : await chamar(
            comPrazo(
              40_000,
              "Prazo excedido ao carregar o ingresso",
              (signal) =>
                cliente.eventosAoVivo.ingresso(
                  { eventoId: proximoEvento.evento.id },
                  { signal },
                ),
            ),
          );
    // Sem presença confirmada, o Eventos ao vivo responde que não há
    // ingresso; qualquer outra falha é a falha desta tela.
    if (
      leituraIngresso !== null &&
      !leituraIngresso.ok &&
      leituraIngresso.codigo !== "NAO_ENCONTRADO"
    ) {
      return { ok: false, erro: leituraIngresso.erro } as const;
    }
    const ingresso =
      leituraIngresso !== null && leituraIngresso.ok
        ? leituraIngresso.valor
        : null;
    const pedidoContinuar = inicio.continuar;
    const pedidoLembrete = inicio.lembreteReflexao;
    const complementos = await resultadoDe(() =>
      Promise.all([
        pedidoContinuar === null
          ? null
          : comPrazo(
              40_000,
              "Prazo excedido ao carregar a aula em andamento",
              (signal) =>
                Promise.all([
                  cliente.conteudo.aula(
                    { aulaId: pedidoContinuar.aulaId },
                    { signal },
                  ),
                  cliente.progresso.daAula(
                    {
                      aulaId: pedidoContinuar.aulaId,
                      titular: {
                        usuarioId: sessao.usuarioId,
                        empresaId: sessao.empresaId,
                      },
                    },
                    { signal },
                  ),
                ]),
            ).then(([aula, progressoAula]) => ({
              aula,
              progressoAula,
              origem: pedidoContinuar.origem,
            })),
        pedidoLembrete === null
          ? null
          : comPrazo(
              40_000,
              "Prazo excedido ao carregar o lembrete de reflexão",
              (signal) =>
                cliente.conteudo.aula(
                  { aulaId: pedidoLembrete.aulaId },
                  { signal },
                ),
            ),
      ]),
    );
    if (!complementos.ok)
      return { ok: false, erro: complementos.falha } as const;
    const [continuar, lembrete] = complementos.valor;
    return {
      ok: true,
      perfil,
      inicio,
      catalogo,
      progresso,
      continuar,
      lembrete,
      perfilInicial,
      checkin,
      ingresso,
    } as const;
  },
  head: () => ({ meta: [{ title: "Início · Trilhas" }] }),
  pendingComponent: EsqueletoInicio,
  component: TelaInicio,
});

const saudacao = (agora: Date) => {
  const hora = agora.getHours();
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
};

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex animate-revelar flex-col gap-3">
      <h2 className="text-base font-black tracking-[-0.02em]">{titulo}</h2>
      {children}
    </section>
  );
}

/** A jornada em ponto de cor e nome curto, no lugar da etiqueta grande. */
function PontoJornada({
  pilar,
  nome,
  escuro,
}: {
  pilar: Pilar;
  nome: string;
  /** Sobre o cartão escuro o texto fica claro. */
  escuro: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-bold",
        escuro ? "text-cinza-100" : "text-muted-foreground",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-2 rounded-redondo",
          corDoPilar[pilar].preenchimento,
        )}
      />
      {nome}
    </span>
  );
}

/** O "por que estou vendo isso?" sempre no canto superior direito do cartão. */
function CantoPorQue({ children }: { children: ReactNode }) {
  return <div className="absolute top-2 right-2 z-10">{children}</div>;
}

/** O prazo em texto: quanto falta e até quando. */
const textoDoPrazo = (prazo: string): string => {
  const dias = diasAte(prazo);
  if (dias < 0) return `Venceu em ${formatarDataCurta(prazo)}`;
  if (dias === 0) return "Vence hoje";
  if (dias === 1) return "Vence amanhã";
  return `Faltam ${dias} dias · até ${formatarDataCurta(prazo)}`;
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

/** O motivo de a aula aparecer em "De onde você parou". */
const motivoContinuar = (progresso: ProgressoAula): string => {
  switch (progresso.tipo) {
    case "texto":
      return "É a leitura que você começou e ainda não concluiu.";
    case "video":
      return `É a aula em que você parou, com ${porcentagem(progresso.fracaoAssistida)} do vídeo assistido.`;
    case "ao_vivo":
      return "É a próxima aula ao vivo do curso que você está fazendo.";
  }
};

/** O motivo de um obrigatório: o texto que a empresa escolheu mostrar e o prazo. */
const motivoObrigatorio = (
  textoVisivel: string | null,
  prazo: string,
): string =>
  [textoVisivel, `O prazo é ${formatarDataLonga(prazo)}.`]
    .filter((texto) => texto !== null)
    .join(" ");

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
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <InicioCarregado dados={dados} />;
}

function InicioCarregado({
  dados,
}: {
  dados: Extract<(typeof Route)["types"]["loaderData"], { ok: true }>;
}) {
  const {
    perfil,
    inicio,
    catalogo,
    progresso,
    continuar,
    lembrete,
    perfilInicial,
    checkin,
    ingresso,
  } = dados;
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [erroPresenca, setErroPresenca] = useState<string | null>(null);
  const obrigatorios = juntarAoCatalogo(inicio.obrigatorios, catalogo.jornadas);
  const recomendados = juntarAoCatalogo(inicio.recomendados, catalogo.jornadas);
  const primeiroNome = perfil.nome.split(" ")[0];

  const confirmarPresenca = async (eventoId: EventoAoVivoId) => {
    setConfirmando(true);
    setErroPresenca(null);
    const resultado = await chamar(
      comPrazo(40_000, "Prazo excedido ao confirmar presença", (signal) =>
        cliente.eventosAoVivo.inscrever({ eventoId }, { signal }),
      ),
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
    <div className="flex flex-col gap-10 pt-4 md:pt-6">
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
        <Card className="animate-revelar gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-black tracking-[-0.02em]">
              Conte um pouco de você para a gente sugerir uma trilha
            </h2>
            <p className="leitura text-sm text-muted-foreground">
              Opcional, 2 minutos: cargo, objetivos, o tempo que você tem por
              semana e uma pergunta aberta.
            </p>
          </div>
          <Link
            to="/perfil-inicial"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "shrink-0 max-md:self-start",
            )}
          >
            Responder o perfil
            <ArrowRight aria-hidden />
          </Link>
        </Card>
      ) : null}

      {checkin.estado === "pendente" ? (
        <Card className="animate-revelar gap-3 p-5 md:flex-row md:items-center md:justify-between md:p-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-black tracking-[-0.02em]">
              Check-in de bem-estar
            </h2>
            <p className="leitura text-sm text-muted-foreground">
              {checkin.momento === "final"
                ? `Você concluiu uma trilha. ${checkin.questionario.perguntas.length} frases rápidas para comparar com o começo.`
                : `${checkin.questionario.perguntas.length} frases rápidas, quando você quiser. Só é guardado com o seu consentimento.`}
            </p>
          </div>
          <Link
            to="/checkin"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "shrink-0 max-md:self-start",
            )}
          >
            Responder
            <ArrowRight aria-hidden />
          </Link>
        </Card>
      ) : null}

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] lg:grid-rows-[auto_auto_auto_1fr] lg:gap-x-10">
        <div className="min-w-0 empty:hidden lg:col-start-1 lg:row-start-1">
          {continuar === null ? null : (
            <Secao titulo="De onde você parou">
              <article className="superficie-escura relative flex flex-col gap-3 overflow-hidden rounded-cartao bg-dark p-6 text-light md:p-8">
                <CantoPorQue>
                  <PorQueEstouVendo
                    forma="icone"
                    cliente={cliente}
                    itemId={`continuar:${continuar.aula.aula.id}`}
                    origem={continuar.origem}
                    titulo="Por que esta aula"
                    item={continuar.aula.aula.titulo}
                    motivo={motivoContinuar(continuar.progressoAula)}
                  />
                </CantoPorQue>
                <div className="flex flex-col gap-2 pr-10">
                  <PontoJornada
                    pilar={continuar.aula.curso.jornada.pilar}
                    nome={continuar.aula.curso.jornada.nome}
                    escuro
                  />
                  <h3 className="text-titulo-3 md:text-titulo-2">
                    {continuar.aula.aula.titulo}
                  </h3>
                  <p className="flex flex-wrap items-center gap-x-2 text-sm text-cinza-100">
                    {continuar.aula.aula.tipo === "texto" ? (
                      <FileText aria-hidden className="size-4" />
                    ) : (
                      <Video aria-hidden className="size-4" />
                    )}
                    {continuar.aula.curso.titulo} · Módulo{" "}
                    {continuar.aula.modulo.posicao} ·{" "}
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
                      className="flex-1 bg-cinza-300 *:data-[slot=progress-indicator]:bg-light"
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
          {obrigatorios.length === 0 ? null : (
            <Secao titulo="Obrigatórios da sua empresa">
              <ul className="flex flex-col gap-3">
                {obrigatorios.map(({ item: obrigatorio, curso, jornada }) => {
                  const perto = diasAte(obrigatorio.prazo) <= 14;
                  return (
                    <li key={obrigatorio.cursoId}>
                      <Card className="relative gap-2 p-5 transition-transform duration-200 ease-mind focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-dark hover:-translate-y-0.5 md:p-5">
                        <CantoPorQue>
                          <PorQueEstouVendo
                            forma="icone"
                            cliente={cliente}
                            itemId={`obrigatorio:${obrigatorio.cursoId}`}
                            origem={obrigatorio.origem}
                            titulo="Por que este curso"
                            item={curso.titulo}
                            motivo={motivoObrigatorio(
                              obrigatorio.origem.textoVisivel,
                              obrigatorio.prazo,
                            )}
                          />
                        </CantoPorQue>
                        <div className="flex flex-col gap-1 pr-10">
                          <PontoJornada
                            pilar={jornada.pilar}
                            nome={jornada.nome}
                            escuro={false}
                          />
                          <h3 className="text-lg font-black tracking-[-0.02em]">
                            <Link
                              to="/cursos/$cursoId"
                              params={{ cursoId: curso.id }}
                              className="outline-none after:absolute after:inset-0 after:content-['']"
                            >
                              {curso.titulo}
                            </Link>
                          </h3>
                        </div>
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                          <span
                            className={cn(
                              "font-bold",
                              perto
                                ? "text-coral-escuro"
                                : "text-muted-foreground",
                            )}
                          >
                            {textoDoPrazo(obrigatorio.prazo)}
                          </span>
                          <span className="text-muted-foreground">
                            {rotuloAvanco(avancoDoCurso(progresso, curso.id))}
                          </span>
                        </p>
                        {obrigatorio.origem.textoVisivel === null ? null : (
                          <p className="text-sm text-muted-foreground">
                            {obrigatorio.origem.textoVisivel}
                          </p>
                        )}
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </Secao>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-10 lg:col-start-2 lg:row-span-4 lg:row-start-1">
          {inicio.proximoEvento === null ? null : (
            <Secao titulo="Próximo encontro">
              {(() => {
                const { evento } = inicio.proximoEvento;
                const jornada = catalogo.jornadas.find(
                  (item) => item.jornada.id === evento.jornadaId,
                )?.jornada;
                const hoje = ehHoje(evento.inicio);
                return (
                  <Card className="relative gap-3 p-5 md:p-5">
                    <CantoPorQue>
                      <PorQueEstouVendo
                        forma="icone"
                        cliente={cliente}
                        itemId={`evento:${evento.id}`}
                        origem={inicio.proximoEvento.origem}
                        titulo="Por que este encontro"
                        item={evento.titulo}
                        motivo={
                          jornada === undefined
                            ? "É o próximo encontro ao vivo da sua empresa."
                            : `É o próximo encontro ao vivo da jornada ${jornada.nome}, que a sua empresa oferece.`
                        }
                      />
                    </CantoPorQue>
                    <div className="flex flex-col gap-1 pr-10">
                      {jornada === undefined ? null : (
                        <PontoJornada
                          pilar={jornada.pilar}
                          nome={jornada.nome}
                          escuro={false}
                        />
                      )}
                      <h3 className="font-black tracking-[-0.02em]">
                        {evento.titulo}
                      </h3>
                    </div>
                    <div className="flex flex-col gap-1 text-sm">
                      <p className="flex items-center gap-1.5">
                        <CalendarDays aria-hidden className="size-4 shrink-0" />
                        <span
                          className={cn(
                            "first-letter:uppercase",
                            hoje && "font-bold",
                          )}
                        >
                          {hoje
                            ? `Hoje · ${formatarHora(evento.inicio)}`
                            : formatarDiaEHora(evento.inicio)}{" "}
                          · {formatarDuracao(evento.duracaoMinutos)}
                        </span>
                      </p>
                      <p className="flex items-start gap-1.5 text-muted-foreground">
                        <MapPin
                          aria-hidden
                          className="mt-0.5 size-4 shrink-0"
                        />
                        <span>
                          {evento.modalidade === "online"
                            ? "Online"
                            : evento.modalidade === "presencial"
                              ? "Presencial"
                              : "Híbrido"}{" "}
                          · {evento.local}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {ingresso === null ? (
                        <Button
                          size="sm"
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
                          className={buttonVariants({ size: "sm" })}
                        >
                          <Ticket aria-hidden />
                          Ver ingresso
                        </Link>
                      )}
                      <Link
                        to="/eventos/$eventoId"
                        params={{ eventoId: evento.id }}
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                        })}
                      >
                        Ver sessões
                      </Link>
                    </div>
                    {erroPresenca === null ? null : (
                      <p
                        role="alert"
                        className="text-sm font-bold text-destructive"
                      >
                        {erroPresenca}
                      </p>
                    )}
                  </Card>
                );
              })()}
            </Secao>
          )}

          {inicio.lembreteReflexao === null || lembrete === null ? null : (
            <Secao titulo="Conseguiu aplicar?">
              <Card className="relative gap-3 p-5 md:p-5">
                <CantoPorQue>
                  <PorQueEstouVendo
                    forma="icone"
                    cliente={cliente}
                    itemId={`lembrete:${inicio.lembreteReflexao.aulaId}`}
                    origem={inicio.lembreteReflexao.origem}
                    titulo="Por que este lembrete"
                    item={lembrete.aula.titulo}
                    motivo={`Na aula “${lembrete.aula.titulo}” você combinou uma ação para aplicar. Este lembrete pergunta como foi.`}
                  />
                </CantoPorQue>
                <p className="pr-10 text-sm text-muted-foreground">
                  Na aula “{lembrete.aula.titulo}” você combinou:
                </p>
                <p className="font-black tracking-[-0.02em]">
                  {inicio.lembreteReflexao.acao}
                </p>
                <p className="text-sm text-muted-foreground">
                  Escreva no seu diário o que mudou desde então. Só você lê.
                </p>
                <Link
                  to="/aulas/$aulaId"
                  params={{ aulaId: inicio.lembreteReflexao.aulaId }}
                  hash="refletir"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "w-fit",
                  )}
                >
                  Refletir agora
                  <ArrowRight aria-hidden />
                </Link>
              </Card>
            </Secao>
          )}

          {resumoJornadas.length === 0 ? null : (
            <Secao titulo="Seu avanço por jornada">
              <Card className="gap-4 p-5 md:p-5">
                <ul className="flex flex-col gap-4">
                  {resumoJornadas.map(({ jornada, concluidas, total }) => (
                    <li key={jornada.id} className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-3">
                        <PontoJornada
                          pilar={jornada.pilar}
                          nome={`${jornada.nome} · ${jornada.tema}`}
                          escuro={false}
                        />
                        <span className="text-xs font-bold">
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
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-3">
          <Secao titulo="Recomendados para você">
            {recomendados.length === 0 ? (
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
              <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">
                {recomendados.map(({ item: recomendado, curso, jornada }) => {
                  return (
                    <li key={recomendado.cursoId} className="flex">
                      <Card className="relative flex-1 gap-2 p-5 transition-transform duration-200 ease-mind focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-dark hover:-translate-y-0.5 md:p-5">
                        <CantoPorQue>
                          <PorQueEstouVendo
                            forma="icone"
                            cliente={cliente}
                            itemId={`recomendado:${recomendado.cursoId}`}
                            origem={recomendado.origem}
                            titulo="Por que este curso"
                            item={curso.titulo}
                            motivo={recomendado.motivo}
                          />
                        </CantoPorQue>
                        <div className="flex flex-col gap-1 pr-10">
                          <PontoJornada
                            pilar={jornada.pilar}
                            nome={jornada.nome}
                            escuro={false}
                          />
                          <h3 className="text-lg font-black tracking-[-0.02em]">
                            <Link
                              to="/cursos/$cursoId"
                              params={{ cursoId: curso.id }}
                              className="outline-none after:absolute after:inset-0 after:content-['']"
                            >
                              {curso.titulo}
                            </Link>
                          </h3>
                        </div>
                        <p className="line-clamp-2 text-sm text-muted-foreground">
                          {recomendado.motivo}
                        </p>
                        <p className="mt-auto flex items-center justify-between gap-3 pt-1 text-sm">
                          <span className="text-muted-foreground">
                            {formatarDuracao(curso.duracaoMinutos)} ·{" "}
                            {curso.totalAulas === 1
                              ? "1 aula"
                              : `${curso.totalAulas} aulas`}
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold">
                            Ver curso
                            <ArrowRight aria-hidden className="size-4" />
                          </span>
                        </p>
                      </Card>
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
