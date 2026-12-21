import { useId, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Check, LoaderCircle, X } from "lucide-react";

import {
  finalidadeCheckinBemEstar,
  type PerguntaBemEstar,
  type Pilar,
  type QuestionarioAtivo,
} from "@mind/contrato";

import { TelaCheia } from "@/componentes/tela-cheia";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Checkbox } from "@/componentes/ui/checkbox";
import { Label } from "@/componentes/ui/label";
import { RadioGroup, RadioGroupItem } from "@/componentes/ui/radio-group";
import { chamar } from "@/contrato/erros";

export const Route = createFileRoute("/_foco/checkin")({
  loader: ({ context: { cliente } }) => cliente.bemEstar.questionarioAtivo(),
  head: () => ({ meta: [{ title: "Check-in de bem-estar · Trilhas" }] }),
  component: TelaCheckin,
});

const nomeDoPilar: Readonly<Record<Pilar, string>> = {
  flow: "Você",
  focus: "Trabalho",
  mastery: "Time",
};

const pilares: readonly Pilar[] = ["flow", "focus", "mastery"];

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
  const questionario = Route.useLoaderData();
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
  const [respostas, setRespostas] = useState<ReadonlyMap<string, number>>(
    new Map(),
  );
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const { perguntas } = questionario.questionario;
  const faltam = perguntas.length - respostas.size;

  const enviar = async () => {
    setEnviando(true);
    setErro(null);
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
        questionarioId: questionario.questionario.id,
        consentimentoId: consentimento.valor.id,
        respostas: perguntas.flatMap((pergunta) => {
          const valor = respostas.get(pergunta.id);
          return valor === undefined
            ? []
            : [{ perguntaId: pergunta.id, valor }];
        }),
      }),
    );
    setEnviando(false);
    if (!checkin.ok) {
      setErro(`Não conseguimos guardar o check-in: ${checkin.mensagem}`);
      return;
    }
    aoConcluir();
  };

  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-titulo-2 md:text-titulo-1">
          Check-in de bem-estar<span className="text-coral">.</span>
        </h1>
        <p className="leitura text-muted-foreground">
          {questionario.momento === "final"
            ? `Você concluiu uma trilha. ${perguntas.length} frases rápidas para comparar com o começo.`
            : `${perguntas.length} frases rápidas sobre você, o trabalho e o time.`}{" "}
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

      {consentido
        ? pilares.map((pilar) => (
            <section key={pilar} className="flex flex-col gap-3">
              <h2 className="text-lg font-black">{nomeDoPilar[pilar]}</h2>
              {perguntas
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
            </section>
          ))
        : null}

      {erro === null ? null : (
        <p role="alert" className="font-bold text-destructive">
          {erro}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          onClick={() => void enviar()}
          disabled={!consentido || faltam > 0 || enviando}
        >
          {enviando ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Check aria-hidden />
          )}
          Enviar
        </Button>
        {consentido && faltam > 0 ? (
          <p className="text-sm text-muted-foreground">
            {faltam === 1 ? "Falta 1 frase" : `Faltam ${faltam} frases`}
          </p>
        ) : null}
      </div>
    </div>
  );
}
