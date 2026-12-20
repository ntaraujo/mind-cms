import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, LoaderCircle, Sparkles } from "lucide-react";

import {
  finalidadeCheckinBemEstar,
  objetivoAlunoSchema,
  type ObjetivoAluno,
  type PerguntaBemEstar,
  type Pilar,
  type QuestionarioAtivo,
  type ResultadoPerfilInicial,
} from "@mind/contrato";

import { EtiquetaJornada } from "@/componentes/pilar";
import { PorQueEstouVendo } from "@/componentes/por-que";
import { TextoComTarjas } from "@/componentes/tarja";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Checkbox } from "@/componentes/ui/checkbox";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { RadioGroup, RadioGroupItem } from "@/componentes/ui/radio-group";
import { Textarea } from "@/componentes/ui/textarea";
import { chamar } from "@/contrato/erros";
import { indexarCatalogo } from "@/lib/catalogo";
import { cn } from "@/lib/utils";
import { useFiltroPrivacidade } from "@/privacidade/filtro";

export const Route = createFileRoute("/_aluno/perfil-inicial")({
  loader: async ({ context: { cliente } }) => {
    const [perfilInicial, questionario, catalogo] = await Promise.all([
      cliente.recomendacao.perfilInicial(),
      cliente.bemEstar.questionarioAtivo(),
      cliente.conteudo.catalogo(),
    ]);
    return { perfilInicial, questionario, catalogo };
  },
  head: () => ({ meta: [{ title: "Perfil inicial · Trilhas" }] }),
  component: TelaPerfilInicial,
});

const rotuloObjetivo: Readonly<Record<ObjetivoAluno, string>> = {
  "decidir-sob-pressao": "Decidir com mais calma sob pressão",
  "proteger-o-foco": "Proteger o meu foco",
  "reencontrar-sentido": "Reencontrar sentido no trabalho",
  "ritmo-sustentavel": "Ter um ritmo de trabalho que dure",
  "fortalecer-o-time": "Fortalecer o meu time",
  "dar-e-receber-feedback": "Dar e receber feedback",
};

/** O tempo por semana vira a meta semanal de aulas do Progresso. */
const opcoesTempo = [
  { aulas: 2, rotulo: "Uns 20 minutos", detalhe: "2 aulas por semana" },
  { aulas: 4, rotulo: "Uns 40 minutos", detalhe: "4 aulas por semana" },
  { aulas: 6, rotulo: "Cerca de 1 hora", detalhe: "6 aulas por semana" },
  { aulas: 10, rotulo: "Umas 2 horas", detalhe: "10 aulas por semana" },
];

const nomeDoPilar: Readonly<Record<Pilar, string>> = {
  flow: "Você",
  focus: "Trabalho",
  mastery: "Time",
};

const MAXIMO_OBJETIVOS = 3;

type Passo = "sobre" | "tempo" | "checkin" | "desafio";
const PASSOS: readonly Passo[] = ["sobre", "tempo", "checkin", "desafio"];

function Moldura({
  passo,
  titulo,
  descricao,
  children,
}: {
  passo: Passo;
  titulo: string;
  descricao: string;
  children: ReactNode;
}) {
  const posicao = PASSOS.indexOf(passo) + 1;
  return (
    <section className="flex animate-revelar flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="rotulo">
          Passo {posicao} de {PASSOS.length}
        </p>
        <div aria-hidden className="grid h-1.5 max-w-sm grid-cols-4 gap-1.5">
          {PASSOS.map((item, indice) => (
            <span
              key={item}
              className={cn(
                "rounded-pilula",
                indice < posicao ? "bg-dark" : "bg-muted",
              )}
            />
          ))}
        </div>
        <h2 className="text-titulo-3 md:text-titulo-2">{titulo}</h2>
        <p className="leitura text-muted-foreground">{descricao}</p>
      </div>
      {children}
    </section>
  );
}

function PerguntaEscala({
  pergunta,
  valor,
  aoMudar,
}: {
  pergunta: PerguntaBemEstar;
  valor: number | undefined;
  aoMudar: (valor: number) => void;
}) {
  const id = useId();
  const pontos = Array.from(
    { length: pergunta.escala.maximo - pergunta.escala.minimo + 1 },
    (_, indice) => pergunta.escala.minimo + indice,
  );
  return (
    <fieldset className="flex flex-col gap-3 rounded-quadro bg-card p-4">
      <legend className="sr-only">{pergunta.texto}</legend>
      <p aria-hidden className="font-bold">
        {pergunta.texto}
      </p>
      <RadioGroup
        value={valor === undefined ? "" : String(valor)}
        onValueChange={(novo) => aoMudar(Number(novo))}
        className="grid grid-cols-5 gap-2"
        aria-label={pergunta.texto}
      >
        {pontos.map((ponto) => (
          <label
            key={ponto}
            htmlFor={`${id}-${ponto}`}
            className="flex min-h-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-quadro text-sm font-bold has-[[data-state=checked]]:bg-cinza-50"
          >
            <RadioGroupItem id={`${id}-${ponto}`} value={String(ponto)} />
            {ponto}
          </label>
        ))}
      </RadioGroup>
      <p className="flex justify-between text-xs text-muted-foreground">
        <span>{pergunta.escala.rotuloMinimo}</span>
        <span>{pergunta.escala.rotuloMaximo}</span>
      </p>
    </fieldset>
  );
}

function CheckIn({
  questionario,
  consentido,
  setConsentido,
  respostas,
  setRespostas,
}: {
  questionario: Extract<QuestionarioAtivo, { estado: "pendente" }>;
  consentido: boolean;
  setConsentido: (valor: boolean) => void;
  respostas: ReadonlyMap<string, number>;
  setRespostas: (valor: ReadonlyMap<string, number>) => void;
}) {
  const idConsentimento = useId();
  const pilares: Pilar[] = ["flow", "focus", "mastery"];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start gap-3 rounded-quadro bg-amarelo p-4">
        <Checkbox
          id={idConsentimento}
          checked={consentido}
          onCheckedChange={(valor) => setConsentido(valor === true)}
          className="mt-0.5"
        />
        <Label
          htmlFor={idConsentimento}
          className="flex flex-col items-start gap-1 leading-snug"
        >
          <span className="font-bold">
            Concordo em guardar minhas respostas do check-in
          </span>
          <span className="text-sm font-medium text-muted-foreground">
            São tratadas como dado sensível. A sua empresa só vê médias de
            grupos com 5 pessoas ou mais, nunca as suas respostas. Você pode
            revogar em Perfil e privacidade.
          </span>
        </Label>
      </div>
      {consentido
        ? pilares.map((pilar) => (
            <div key={pilar} className="flex flex-col gap-3">
              <h3 className="text-lg font-black">{nomeDoPilar[pilar]}</h3>
              {questionario.questionario.perguntas
                .filter((pergunta) => pergunta.pilar === pilar)
                .map((pergunta) => (
                  <PerguntaEscala
                    key={pergunta.id}
                    pergunta={pergunta}
                    valor={respostas.get(pergunta.id)}
                    aoMudar={(valor) => {
                      const novas = new Map(respostas);
                      novas.set(pergunta.id, valor);
                      setRespostas(novas);
                    }}
                  />
                ))}
            </div>
          ))
        : null}
    </div>
  );
}

/** A resposta aberta é coberta no aparelho antes de sair dele. */
function Desafio({
  texto,
  setTexto,
  enviando,
  aoEnviar,
}: {
  texto: string;
  setTexto: (valor: string) => void;
  enviando: boolean;
  aoEnviar: (desafio: string | null) => void;
}) {
  const { estado, proteger, tentarDeNovo } = useFiltroPrivacidade();
  const [protegido, setProtegido] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const id = useId();
  const vazio = texto.trim() === "";

  const enviar = async () => {
    if (vazio) {
      aoEnviar(null);
      return;
    }
    setErro(null);
    try {
      const resultado = await proteger(texto.trim());
      setProtegido(resultado.texto);
      aoEnviar(resultado.texto);
    } catch (falha) {
      setErro(
        `O filtro de dados pessoais falhou e nada foi enviado: ${falha instanceof Error ? falha.message : String(falha)}`,
      );
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Label htmlFor={id} className="font-bold">
        Qual desafio você vive agora no trabalho?
      </Label>
      <Textarea
        id={id}
        value={texto}
        maxLength={1000}
        onChange={(evento) => setTexto(evento.target.value)}
        placeholder="Ex.: muitas reuniões e pouco tempo para pensar."
      />
      <p className="text-sm text-muted-foreground">
        Opcional. O texto não fica guardado: ele só escolhe um tema, e nomes,
        documentos e contatos são cobertos neste aparelho antes de enviar.
      </p>
      {vazio || estado.fase === "pronto" ? null : estado.fase === "falhou" ? (
        <div role="alert" className="flex flex-col gap-2 text-sm">
          <p className="font-bold">
            O filtro de dados pessoais não carregou: {estado.motivo}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={tentarDeNovo}
          >
            Tentar carregar de novo
          </Button>
          <p>Você pode apagar o texto e seguir sem a pergunta aberta.</p>
        </div>
      ) : (
        <p role="status" className="inline-flex items-center gap-2 text-sm">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Preparando o filtro de dados pessoais neste aparelho.
        </p>
      )}
      {protegido === null ? null : (
        <div className="rounded-quadro bg-card p-4 text-sm">
          <p className="font-bold">O que foi enviado</p>
          <TextoComTarjas texto={protegido} className="text-muted-foreground" />
        </div>
      )}
      {erro === null ? null : (
        <p role="alert" className="text-sm font-bold text-destructive">
          {erro}
        </p>
      )}
      <div>
        <Button
          onClick={() => void enviar()}
          disabled={enviando || (!vazio && estado.fase !== "pronto")}
        >
          {enviando ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Sparkles aria-hidden />
          )}
          Ver a trilha sugerida
        </Button>
      </div>
    </div>
  );
}

function Resultado({ resultado }: { resultado: ResultadoPerfilInicial }) {
  const { catalogo } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const item = indexarCatalogo(catalogo.jornadas).get(
    resultado.sugestao.cursoId,
  );
  if (item === undefined) {
    throw new Error(
      `A sugestão citou o curso ${resultado.sugestao.cursoId}, fora do catálogo`,
    );
  }
  const { curso, jornada } = item;
  return (
    <section className="flex animate-revelar flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="rotulo">Pronto</p>
        <h2 className="text-titulo-2">Sua trilha sugerida</h2>
      </div>
      <Card className="gap-4 md:p-8">
        <EtiquetaJornada
          pilar={jornada.pilar}
          nome={jornada.nome}
          tema={jornada.tema}
        />
        <h3 className="text-titulo-3 md:text-titulo-2">{curso.titulo}</h3>
        <p className="leitura rounded-quadro bg-cinza-50 p-4">
          <span className="font-bold">Por quê: </span>
          {resultado.sugestao.motivo}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/cursos/$cursoId"
            params={{ cursoId: curso.id }}
            className={buttonVariants({ variant: "default" })}
          >
            Ver o curso
            <ArrowRight aria-hidden />
          </Link>
          <Link to="/inicio" className={buttonVariants({ variant: "outline" })}>
            Ir para o início
          </Link>
          <PorQueEstouVendo
            cliente={cliente}
            itemId={`sugestao:${curso.id}`}
            origem={resultado.sugestao.origem}
            assunto={`a sugestão de ${curso.titulo}`}
          />
        </div>
      </Card>
    </section>
  );
}

function TelaPerfilInicial() {
  const { perfilInicial, questionario: questionarioCarregado } =
    Route.useLoaderData();
  const [questionario, setQuestionario] = useState(questionarioCarregado);
  const { cliente } = Route.useRouteContext();
  const anterior =
    perfilInicial.estado === "respondido" ? perfilInicial.perfil : null;
  const [passo, setPasso] = useState<Passo>("sobre");
  const [cargo, setCargo] = useState(anterior === null ? "" : anterior.cargo);
  const [lidera, setLidera] = useState<boolean | null>(
    anterior === null ? null : anterior.lidera,
  );
  const [objetivos, setObjetivos] = useState<readonly ObjetivoAluno[]>(
    anterior === null ? [] : anterior.objetivos,
  );
  const [aulasPorSemana, setAulasPorSemana] = useState<number | null>(null);
  const [consentido, setConsentido] = useState(false);
  const [respostas, setRespostas] = useState<ReadonlyMap<string, number>>(
    new Map(),
  );
  const [desafio, setDesafio] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoPerfilInicial | null>(
    null,
  );
  const idCargo = useId();

  const checkinPendente =
    questionario.estado === "pendente" ? questionario : null;
  const checkinCompleto =
    checkinPendente !== null &&
    respostas.size === checkinPendente.questionario.perguntas.length;

  const sobreValido =
    cargo.trim() !== "" && lidera !== null && objetivos.length > 0;

  const alternarObjetivo = (objetivo: ObjetivoAluno, marcado: boolean) =>
    setObjetivos((atuais) =>
      marcado
        ? [...atuais, objetivo]
        : atuais.filter((item) => item !== objetivo),
    );

  const concluir = async (textoDesafio: string | null) => {
    if (lidera === null || aulasPorSemana === null) return;
    setEnviando(true);
    setErro(null);
    const meta = await chamar(
      cliente.progresso.definirMetaSemanal({ aulasPorSemana }),
    );
    if (!meta.ok) {
      setEnviando(false);
      setErro(`Não conseguimos guardar o tempo por semana: ${meta.mensagem}`);
      return;
    }
    // As respostas pertencem ao formulário exibido, não a uma nova oferta.
    const estadoCheckin =
      checkinPendente !== null && consentido && checkinCompleto
        ? await chamar(cliente.bemEstar.questionarioAtivo())
        : null;
    if (estadoCheckin !== null && !estadoCheckin.ok) {
      setEnviando(false);
      setErro(`Não conseguimos conferir o check-in: ${estadoCheckin.mensagem}`);
      return;
    }
    if (checkinPendente !== null && estadoCheckin !== null) {
      const ofertaAtual = estadoCheckin.valor;
      if (
        ofertaAtual.estado !== "pendente" ||
        ofertaAtual.momento !== checkinPendente.momento ||
        ofertaAtual.questionario.id !== checkinPendente.questionario.id
      ) {
        setQuestionario(ofertaAtual);
        setRespostas(new Map());
        setConsentido(false);
        setPasso("checkin");
        setEnviando(false);
        setErro(
          "O check-in mudou. Suas respostas anteriores não foram enviadas.",
        );
        return;
      }
      const consentimento = await chamar(
        cliente.privacidade.registrarConsentimento({
          finalidade: finalidadeCheckinBemEstar,
          decisao: "concedido",
        }),
      );
      if (!consentimento.ok) {
        setEnviando(false);
        setErro(
          `Não conseguimos registrar o consentimento: ${consentimento.mensagem}`,
        );
        return;
      }
      const checkin = await chamar(
        cliente.bemEstar.responderCheckin({
          momento: checkinPendente.momento,
          questionarioId: checkinPendente.questionario.id,
          consentimentoId: consentimento.valor.id,
          respostas: checkinPendente.questionario.perguntas.flatMap(
            (pergunta) => {
              const valor = respostas.get(pergunta.id);
              return valor === undefined
                ? []
                : [{ perguntaId: pergunta.id, valor }];
            },
          ),
        }),
      );
      if (!checkin.ok) {
        setEnviando(false);
        setErro(`Não conseguimos guardar o check-in: ${checkin.mensagem}`);
        return;
      }
    }
    const perfil = await chamar(
      cliente.recomendacao.responderPerfilInicial({
        cargo: cargo.trim(),
        lidera,
        objetivos,
        desafio: textoDesafio,
      }),
    );
    setEnviando(false);
    if (!perfil.ok) {
      setErro(`Não conseguimos guardar o perfil: ${perfil.mensagem}`);
      return;
    }
    setResultado(perfil.valor);
  };

  const proximo = (evento: FormEvent) => {
    evento.preventDefault();
    const indice = PASSOS.indexOf(passo);
    const seguinte = PASSOS[indice + 1];
    if (seguinte !== undefined) setPasso(seguinte);
  };
  const voltar = () => {
    const indice = PASSOS.indexOf(passo);
    const antes = PASSOS[indice - 1];
    if (antes !== undefined) setPasso(antes);
  };

  return (
    <div className="flex max-w-2xl flex-col gap-8 pt-4 md:pt-6">
      <header className="flex flex-col gap-2">
        <p className="rotulo">Perfil inicial · opcional</p>
        <h1 className="text-titulo-2 md:text-titulo-1">
          Conte um pouco de você<span className="text-coral">.</span>
        </h1>
      </header>

      {resultado !== null ? (
        <Resultado resultado={resultado} />
      ) : (
        <form onSubmit={proximo} className="flex flex-col gap-8">
          {passo === "sobre" ? (
            <Moldura
              passo="sobre"
              titulo="Sobre você"
              descricao="Usamos isto só para sugerir trilhas. Você muda quando quiser."
            >
              <div className="flex flex-col gap-2">
                <Label htmlFor={idCargo} className="font-bold">
                  Seu cargo
                </Label>
                <Input
                  id={idCargo}
                  value={cargo}
                  maxLength={80}
                  onChange={(evento) => setCargo(evento.target.value)}
                  autoComplete="organization-title"
                />
              </div>
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-3 font-bold">Você lidera um time?</legend>
                <RadioGroup
                  value={lidera === null ? "" : lidera ? "sim" : "nao"}
                  onValueChange={(valor) => setLidera(valor === "sim")}
                  className="flex gap-3"
                >
                  {[
                    { valor: "sim", rotulo: "Sim" },
                    { valor: "nao", rotulo: "Não" },
                  ].map((opcao) => (
                    <label
                      key={opcao.valor}
                      className="flex min-h-12 cursor-pointer items-center gap-3 rounded-pilula bg-card px-5 font-bold"
                    >
                      <RadioGroupItem value={opcao.valor} />
                      {opcao.rotulo}
                    </label>
                  ))}
                </RadioGroup>
              </fieldset>
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-1 font-bold">
                  O que você quer trabalhar agora?
                </legend>
                <p className="text-sm text-muted-foreground">
                  Escolha até {MAXIMO_OBJETIVOS}.
                </p>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {objetivoAlunoSchema.options.map((objetivo) => {
                    const marcado = objetivos.includes(objetivo);
                    const cheio =
                      !marcado && objetivos.length >= MAXIMO_OBJETIVOS;
                    return (
                      <li key={objetivo}>
                        <label
                          className={cn(
                            "flex min-h-14 cursor-pointer items-center gap-3 rounded-quadro bg-card px-4 py-3 font-bold",
                            cheio && "cursor-not-allowed opacity-50",
                          )}
                        >
                          <Checkbox
                            checked={marcado}
                            disabled={cheio}
                            onCheckedChange={(valor) =>
                              alternarObjetivo(objetivo, valor === true)
                            }
                          />
                          {rotuloObjetivo[objetivo]}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            </Moldura>
          ) : null}

          {passo === "tempo" ? (
            <Moldura
              passo="tempo"
              titulo="Quanto tempo você tem por semana?"
              descricao="Vira a sua meta semanal. Faltar um dia não zera nada, e não há ranking."
            >
              <RadioGroup
                value={aulasPorSemana === null ? "" : String(aulasPorSemana)}
                onValueChange={(valor) => setAulasPorSemana(Number(valor))}
                className="grid gap-2 sm:grid-cols-2"
                aria-label="Tempo por semana"
              >
                {opcoesTempo.map((opcao) => (
                  <label
                    key={opcao.aulas}
                    className="flex min-h-16 cursor-pointer items-center gap-3 rounded-quadro bg-card px-4 py-3"
                  >
                    <RadioGroupItem value={String(opcao.aulas)} />
                    <span className="flex flex-col">
                      <span className="font-bold">{opcao.rotulo}</span>
                      <span className="text-sm text-muted-foreground">
                        {opcao.detalhe}
                      </span>
                    </span>
                  </label>
                ))}
              </RadioGroup>
            </Moldura>
          ) : null}

          {passo === "checkin" ? (
            <Moldura
              passo="checkin"
              titulo="Check-in de bem-estar"
              descricao="Quinze frases rápidas sobre você, o trabalho e o time. É opcional: sem o seu consentimento, nada é guardado."
            >
              {checkinPendente === null ? (
                <p className="rounded-quadro bg-card p-4">
                  {questionario.estado === "desligado"
                    ? "O check-in de bem-estar está desligado na sua empresa."
                    : "Você já respondeu o check-in. O próximo aparece quando você concluir uma trilha."}
                </p>
              ) : (
                <CheckIn
                  questionario={checkinPendente}
                  consentido={consentido}
                  setConsentido={setConsentido}
                  respostas={respostas}
                  setRespostas={setRespostas}
                />
              )}
            </Moldura>
          ) : null}

          {passo === "desafio" ? (
            <Moldura
              passo="desafio"
              titulo="Uma pergunta aberta"
              descricao="Em uma ou duas frases. Ela ajuda a escolher entre as trilhas do seu pacote."
            >
              <Desafio
                texto={desafio}
                setTexto={setDesafio}
                enviando={enviando}
                aoEnviar={(texto) => void concluir(texto)}
              />
            </Moldura>
          ) : null}

          {erro === null ? null : (
            <p role="alert" className="font-bold text-destructive">
              {erro}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            {passo === "sobre" ? (
              <Link
                to="/inicio"
                className={buttonVariants({ variant: "outline" })}
              >
                Agora não
              </Link>
            ) : (
              <Button type="button" variant="outline" onClick={voltar}>
                <ArrowLeft aria-hidden />
                Voltar
              </Button>
            )}
            {passo === "desafio" ? null : (
              <Button
                type="submit"
                disabled={
                  (passo === "sobre" && !sobreValido) ||
                  (passo === "tempo" && aulasPorSemana === null) ||
                  (passo === "checkin" && consentido && !checkinCompleto)
                }
              >
                {passo === "checkin" && checkinPendente !== null && !consentido
                  ? "Pular o check-in"
                  : "Continuar"}
                <ArrowRight aria-hidden />
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
