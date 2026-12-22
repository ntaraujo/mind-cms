import { useEffect, useId, useRef, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, LoaderCircle, X } from "lucide-react";

import {
  finalidadeCheckinBemEstar,
  type PerguntaBemEstar,
  type Pilar,
  type QuestionarioAtivo,
} from "@mind/contrato";

import { TelaErro } from "@/componentes/estados";
import { TelaCheia } from "@/componentes/tela-cheia";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Checkbox } from "@/componentes/ui/checkbox";
import { Label } from "@/componentes/ui/label";
import { Progress } from "@/componentes/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/componentes/ui/radio-group";
import { chamar } from "@/contrato/erros";
import { comPrazo } from "@/lib/prazo";

export const Route = createFileRoute("/_foco/checkin")({
  loader: ({ context: { cliente } }) =>
    chamar(
      comPrazo(40_000, "Prazo excedido ao carregar o check-in", (signal) =>
        cliente.bemEstar.questionarioAtivo(undefined, { signal }),
      ),
    ),
  head: () => ({ meta: [{ title: "Check-in de bem-estar · Trilhas" }] }),
  component: TelaCheckin,
});

const nomeDoPilar: Readonly<Record<Pilar, string>> = {
  flow: "Você",
  focus: "Trabalho",
  mastery: "Time",
};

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
    <div className="flex flex-col gap-3">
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
            className="flex min-h-16 cursor-pointer flex-col items-center justify-center gap-2 font-bold text-muted-foreground has-[[data-state=checked]]:text-foreground"
          >
            <RadioGroupItem
              id={`${id}-${ponto}`}
              value={String(ponto)}
              className="size-8 [&_svg]:size-3.5"
            />
            {ponto}
          </label>
        ))}
      </RadioGroup>
      <p className="flex justify-between gap-4 text-sm text-muted-foreground">
        <span>{pergunta.escala.rotuloMinimo}</span>
        <span className="text-right">{pergunta.escala.rotuloMaximo}</span>
      </p>
    </div>
  );
}

const linkInicio = (rotulo: string) => (
  <Link
    to="/inicio"
    className={buttonVariants({ variant: "ghost", size: "sm" })}
  >
    <X aria-hidden />
    {rotulo}
  </Link>
);

function TelaCheckin() {
  const leitura = Route.useLoaderData();
  if (!leitura.ok) return <TelaErro error={leitura.erro} />;
  return <Checkin questionario={leitura.valor} />;
}

function Checkin({ questionario }: { questionario: QuestionarioAtivo }) {
  const [respondido, setRespondido] = useState(false);

  if (respondido) {
    return (
      <TelaCheia saida={linkInicio("Fechar")}>
        <section className="flex max-w-2xl animate-revelar flex-col gap-4">
          <h1 className="text-titulo-2 md:text-titulo-1">
            Obrigado<span className="text-coral">.</span>
          </h1>
          <p className="leitura text-muted-foreground">
            Suas respostas foram guardadas. A sua empresa só vê médias de
            grupos, nunca as suas respostas.
          </p>
          <Link to="/inicio" className={buttonVariants({ className: "w-fit" })}>
            Ir para o início
            <ArrowRight aria-hidden />
          </Link>
        </section>
      </TelaCheia>
    );
  }

  if (questionario.estado !== "pendente") {
    return (
      <TelaCheia saida={linkInicio("Fechar")}>
        <section className="flex max-w-2xl flex-col gap-4">
          <h1 className="text-titulo-2 md:text-titulo-1">
            Check-in de bem-estar<span className="text-coral">.</span>
          </h1>
          <p className="leitura text-muted-foreground">
            {questionario.estado === "desligado"
              ? "O check-in de bem-estar está desligado na sua empresa."
              : "Não há check-in para responder agora. O próximo aparece quando você concluir uma trilha."}
          </p>
          <Link
            to="/inicio"
            className={buttonVariants({
              variant: "outline",
              className: "w-fit",
            })}
          >
            Ir para o início
          </Link>
        </section>
      </TelaCheia>
    );
  }

  return (
    <TelaCheia saida={linkInicio("Fazer depois")}>
      <Formulario
        questionario={questionario}
        aoConcluir={() => setRespondido(true)}
      />
    </TelaCheia>
  );
}

function Formulario({
  questionario,
  aoConcluir,
}: {
  questionario: Extract<QuestionarioAtivo, { estado: "pendente" }>;
  aoConcluir: () => void;
}) {
  const { cliente } = Route.useRouteContext();
  const idConsentimento = useId();
  const [consentido, setConsentido] = useState(false);
  // `null` é a abertura, com o consentimento; depois, uma pergunta por vez.
  const [passo, setPasso] = useState<number | null>(null);
  const [respostas, setRespostas] = useState<ReadonlyMap<string, number>>(
    new Map(),
  );
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const tituloPergunta = useRef<HTMLHeadingElement>(null);
  const { perguntas } = questionario.questionario;

  // A cada pergunta nova, o foco vai para ela, para teclado e leitor de tela.
  useEffect(() => {
    if (passo !== null) tituloPergunta.current?.focus();
  }, [passo]);

  const irPara = (novo: number | null) => {
    setErro(null);
    setPasso(novo);
  };

  const enviar = async () => {
    setEnviando(true);
    setErro(null);
    const consentimento = await chamar(
      comPrazo(40_000, "Prazo excedido ao registrar consentimento", (signal) =>
        cliente.privacidade.registrarConsentimento(
          { finalidade: finalidadeCheckinBemEstar, decisao: "concedido" },
          { signal },
        ),
      ),
    );
    if (!consentimento.ok) {
      setEnviando(false);
      setErro(
        `Não conseguimos registrar o consentimento: ${consentimento.mensagem}`,
      );
      return;
    }
    const checkin = await chamar(
      comPrazo(40_000, "Prazo excedido ao enviar o check-in", (signal) =>
        cliente.bemEstar.responderCheckin(
          {
            questionarioId: questionario.questionario.id,
            consentimentoId: consentimento.valor.id,
            respostas: perguntas.flatMap((pergunta) => {
              const valor = respostas.get(pergunta.id);
              return valor === undefined
                ? []
                : [{ perguntaId: pergunta.id, valor }];
            }),
          },
          { signal },
        ),
      ),
    );
    setEnviando(false);
    if (!checkin.ok) {
      setErro(`Não conseguimos guardar o check-in: ${checkin.mensagem}`);
      return;
    }
    aoConcluir();
  };

  if (passo === null) {
    return (
      <div className="flex max-w-2xl flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-titulo-2 md:text-titulo-1">
            Check-in de bem-estar<span className="text-coral">.</span>
          </h1>
          <p className="leitura text-muted-foreground">
            {questionario.momento === "final"
              ? `Você concluiu uma trilha. ${perguntas.length} frases rápidas para comparar com o começo, uma por vez.`
              : `${perguntas.length} frases rápidas sobre você, o trabalho e o time, uma por vez.`}{" "}
            Opcional, e você pode fazer depois.
          </p>
        </header>

        <Card className="flex-row items-start gap-3 bg-amarelo p-4 md:p-4">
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
              revogar em Configurações e privacidade.
            </span>
          </Label>
        </Card>

        <Button
          className="w-fit"
          onClick={() => irPara(0)}
          disabled={!consentido}
        >
          Começar
          <ArrowRight aria-hidden />
        </Button>
      </div>
    );
  }

  // A pergunta da vez sai da própria lista, iterada; o passo só a escolhe.
  return perguntas.flatMap((pergunta, indice) => {
    if (indice !== passo) return [];
    const ultima = passo === perguntas.length - 1;
    const respondida = respostas.has(pergunta.id);

    // Escolher só marca a resposta; quem avança é o botão Avançar.
    const responder = (valor: number) => {
      const novas = new Map(respostas);
      novas.set(pergunta.id, valor);
      setRespostas(novas);
    };

    return [
      <div key={pergunta.id} className="flex max-w-2xl flex-col gap-8">
        <div className="flex flex-col gap-3">
          <p className="text-sm font-bold text-muted-foreground">
            Pergunta {passo + 1} de {perguntas.length} ·{" "}
            {nomeDoPilar[pergunta.pilar]}
          </p>
          <Progress
            value={((passo + (respondida ? 1 : 0)) / perguntas.length) * 100}
            aria-label="Progresso do check-in"
            className="h-1.5"
          />
        </div>

        <section
          key={pergunta.id}
          className="flex animate-revelar flex-col gap-8"
        >
          <h1
            ref={tituloPergunta}
            tabIndex={-1}
            className="text-titulo-3 outline-none md:text-titulo-2"
          >
            {pergunta.texto}
          </h1>
          <PerguntaEscala
            pergunta={pergunta}
            valor={respostas.get(pergunta.id)}
            aoMudar={responder}
          />
        </section>

        {erro === null ? null : (
          <p role="alert" className="font-bold text-destructive">
            {erro}
          </p>
        )}

        {/* No celular, os dois botões dividem a largura; no computador, cada um num lado. */}
        <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center sm:justify-between">
          <Button
            variant="outline"
            onClick={() => irPara(passo === 0 ? null : passo - 1)}
            disabled={enviando}
          >
            <ArrowLeft aria-hidden />
            Voltar
          </Button>
          {ultima ? (
            <Button
              onClick={() => void enviar()}
              disabled={!respondida || enviando}
            >
              {enviando ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : (
                <Check aria-hidden />
              )}
              Enviar
            </Button>
          ) : (
            <Button onClick={() => irPara(passo + 1)} disabled={!respondida}>
              Avançar
              <ArrowRight aria-hidden />
            </Button>
          )}
        </div>
      </div>,
    ];
  });
}
