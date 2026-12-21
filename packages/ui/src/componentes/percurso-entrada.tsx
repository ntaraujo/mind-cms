import { useRef, useState, type PointerEvent } from "react";
import type { Pilar } from "@mind/contrato";
import { BookOpen, Check, MessageCircle, Target } from "lucide-react";

import { corDoPilar } from "@/componentes/pilar";
import { cn } from "@/lib/utils";

/**
 * Vitrine da tela de entrada: uma aula de exemplo percorre aprender, aplicar e
 * refletir, e a vitrine passa de uma jornada à outra quando a barra termina.
 * Não há relógio: quem avança é o fim da animação da barra. Com movimento
 * reduzido a animação não existe, então a vitrine fica parada, já concluída.
 */

interface JornadaVitrine {
  readonly pilar: Pilar;
  readonly nome: string;
  readonly tema: string;
  readonly frase: string;
  readonly curso: string;
  readonly aula: string;
  readonly etapas: Readonly<Record<Etapa, string>>;
}

type Etapa = "aprender" | "aplicar" | "refletir";

/** Cursos e módulos de `packages/seed/conteudo/cursos`. */
const jornadas: Readonly<Record<Pilar, JornadaVitrine>> = {
  flow: {
    pilar: "flow",
    nome: "Flow",
    tema: "Você",
    frase: "Liderar a si sob pressão",
    curso: "Decisão sob pressão",
    aula: "Perguntas que destravam",
    etapas: {
      aprender: "Leitura curta sobre o pré-mortem",
      aplicar: "Faça o pré-mortem da próxima decisão",
      refletir: "O que mudou na sua escolha?",
    },
  },
  focus: {
    pilar: "focus",
    nome: "Focus",
    tema: "Trabalho",
    frase: "Dar sentido ao trabalho",
    curso: "Significado no trabalho",
    aula: "Sentido no dia a dia",
    etapas: {
      aprender: "Vídeo sobre autonomia e impacto",
      aplicar: "Redesenhe uma tarefa da semana",
      refletir: "Onde você viu impacto hoje?",
    },
  },
  mastery: {
    pilar: "mastery",
    nome: "Mastery",
    tema: "Time",
    frase: "Times que falam cedo",
    curso: "Segurança psicológica na prática",
    aula: "Ações cotidianas e liderança",
    etapas: {
      aprender: "Leitura sobre perguntar e admitir",
      aplicar: "Abra a próxima reunião com uma pergunta",
      refletir: "Quem falou primeiro desta vez?",
    },
  },
};

const ordem = ["flow", "focus", "mastery"] as const satisfies readonly Pilar[];

const seguinte: Readonly<Record<Pilar, Pilar>> = {
  flow: "focus",
  focus: "mastery",
  mastery: "flow",
};

/** Cada etapa acende quando a barra chega nela e ganha o visto ao terminar. */
const etapas = [
  {
    etapa: "aprender",
    nome: "Aprender",
    Icone: BookOpen,
    atraso: "[animation-delay:0ms]",
    marca: "[animation-delay:2100ms]",
  },
  {
    etapa: "aplicar",
    nome: "Aplicar",
    Icone: Target,
    atraso: "[animation-delay:2400ms]",
    marca: "[animation-delay:4500ms]",
  },
  {
    etapa: "refletir",
    nome: "Refletir",
    Icone: MessageCircle,
    atraso: "[animation-delay:4800ms]",
    marca: "[animation-delay:6900ms]",
  },
] as const;

/** Mesma luz que segue o ponteiro no cartão grande e nos pequenos. */
const luz = cn(
  "pointer-events-none absolute -inset-px opacity-0 transition-opacity duration-300 ease-mind",
  "bg-[radial-gradient(circle_at_var(--luz-x,50%)_var(--luz-y,50%),color-mix(in_srgb,var(--color-light)_12%,transparent),transparent_55%)]",
);

/** Guarda onde o ponteiro está, em porcentagem, para a luz seguir. */
const posicionarLuz = (alvo: HTMLElement, x: number, y: number) => {
  const caixa = alvo.getBoundingClientRect();
  alvo.style.setProperty(
    "--luz-x",
    `${(((x - caixa.left) / caixa.width) * 100).toFixed(1)}%`,
  );
  alvo.style.setProperty(
    "--luz-y",
    `${(((y - caixa.top) / caixa.height) * 100).toFixed(1)}%`,
  );
};

export function PercursoEntrada() {
  const [pilar, setPilar] = useState<Pilar>("flow");
  const [fixada, setFixada] = useState(false);
  const cartao = useRef<HTMLDivElement>(null);
  const jornada = jornadas[pilar];
  const cor = corDoPilar[jornada.pilar];
  const pausa = fixada ? "[animation-play-state:paused]" : "";

  const inclinar = (evento: PointerEvent<HTMLDivElement>) => {
    const alvo = cartao.current;
    if (alvo === null || evento.pointerType !== "mouse") {
      return;
    }
    const caixa = alvo.getBoundingClientRect();
    const x = (evento.clientX - caixa.left) / caixa.width - 0.5;
    const y = (evento.clientY - caixa.top) / caixa.height - 0.5;
    alvo.style.setProperty("--girar-x", `${(-y * 6).toFixed(2)}deg`);
    alvo.style.setProperty("--girar-y", `${(x * 8).toFixed(2)}deg`);
    posicionarLuz(alvo, evento.clientX, evento.clientY);
  };

  const endireitar = () => {
    const alvo = cartao.current;
    if (alvo === null) {
      return;
    }
    alvo.style.setProperty("--girar-x", "0deg");
    alvo.style.setProperty("--girar-y", "0deg");
  };

  return (
    <div className="flex w-full max-w-md flex-col gap-5 baixa:gap-4">
      <figure
        aria-label="Como é uma aula: aprender, aplicar e refletir, nas três jornadas"
        className="[perspective:900px]"
        onPointerEnter={() => setFixada(true)}
        onPointerLeave={() => {
          setFixada(false);
          endireitar();
        }}
        onPointerMove={inclinar}
      >
        <div
          ref={cartao}
          aria-hidden
          className={cn(
            "relative overflow-hidden rounded-cartao bg-cinza-300 p-5 shadow-flutuante baixa:p-4",
            "transition-transform duration-300 ease-mind",
            "motion-safe:[transform:rotateX(var(--girar-x,0deg))_rotateY(var(--girar-y,0deg))]",
          )}
        >
          <span className={cn(luz, fixada && "opacity-100")} />
          <div key={pilar} className="relative flex flex-col gap-4 baixa:gap-3">
            <div className="flex items-center justify-between gap-3 animate-revelar">
              <span
                className={cn(
                  "rounded-pilula px-3 py-1 text-xs font-bold",
                  cor.preenchimento,
                  cor.textoSobrePreenchimento,
                )}
              >
                {jornada.nome} · {jornada.tema}
              </span>
              <span className="text-xs text-cinza-100">Aula de hoje</span>
            </div>
            <div className="flex flex-col gap-1 animate-revelar">
              <span className="truncate text-xs text-cinza-100">
                {jornada.curso}
              </span>
              <span className="truncate text-lg font-black tracking-[-0.025em]">
                {jornada.aula}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-pilula bg-dark">
              <div
                className={cn(
                  "h-full origin-left rounded-pilula animate-percurso-barra motion-reduce:animate-none",
                  cor.preenchimento,
                  pausa,
                )}
                onAnimationEnd={(evento) => {
                  if (evento.target === evento.currentTarget) {
                    setPilar((atual) => seguinte[atual]);
                  }
                }}
              />
            </div>
            <ol className="flex flex-col gap-2">
              {etapas.map(({ etapa, nome, Icone, atraso, marca }) => (
                <li
                  key={nome}
                  className={cn(
                    "flex items-center gap-3 rounded-quadro bg-dark/60 p-3 animate-percurso-etapa motion-reduce:animate-none baixa:py-2",
                    atraso,
                    pausa,
                  )}
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-redondo",
                      cor.tom16,
                    )}
                  >
                    <Icone className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold tracking-[0.04em] uppercase text-cinza-100">
                      {nome}
                    </span>
                    <span className="block truncate text-sm">
                      {jornada.etapas[etapa]}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-redondo animate-percurso-marca motion-reduce:animate-none",
                      cor.preenchimento,
                      cor.textoSobrePreenchimento,
                      marca,
                      pausa,
                    )}
                  >
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </figure>

      <ul className="hidden flex-col gap-3 sm:flex baixa:grid baixa:grid-cols-3">
        {ordem.map((chave) => {
          const item = jornadas[chave];
          const ativa = chave === pilar;
          return (
            <li
              key={item.pilar}
              onPointerEnter={() => {
                setPilar(chave);
                setFixada(true);
              }}
              onPointerLeave={() => setFixada(false)}
              onPointerMove={(evento) => {
                if (evento.pointerType === "mouse") {
                  posicionarLuz(
                    evento.currentTarget,
                    evento.clientX,
                    evento.clientY,
                  );
                }
              }}
              className={cn(
                "group relative flex items-center gap-4 overflow-hidden rounded-quadro p-4 transition-colors duration-300 ease-mind baixa:flex-col baixa:items-start baixa:gap-2 baixa:p-3",
                ativa ? "bg-cinza-300" : "bg-cinza-300/50",
              )}
            >
              <span
                aria-hidden
                className={cn(luz, "group-hover:opacity-100")}
              />
              {/* Tamanho fixo: só a escala muda, então nada em volta se mexe. */}
              <span
                aria-hidden
                className={cn(
                  "relative h-12 w-2 shrink-0 origin-center rounded-pilula transition-transform duration-300 ease-mind",
                  "baixa:h-1.5 baixa:w-12 baixa:origin-left",
                  ativa
                    ? "scale-100"
                    : "scale-y-[0.8] group-hover:scale-y-100 baixa:scale-x-[0.66] baixa:scale-y-100 baixa:group-hover:scale-x-100",
                  corDoPilar[item.pilar].preenchimento,
                )}
              />
              <span className="relative min-w-0 flex-1">
                <span className="block font-bold baixa:text-sm">
                  {item.nome} · {item.tema}
                </span>
                <span className="block text-sm text-cinza-100 baixa:text-xs">
                  {item.frase}
                </span>
              </span>
              <span
                aria-hidden
                className="relative flex h-7 items-end gap-1 baixa:hidden"
              >
                {[0, 1, 2].map((passo) => (
                  <span
                    key={passo}
                    className={cn(
                      "h-full w-1.5 origin-bottom rounded-pilula transition-[transform,opacity] duration-300 ease-mind",
                      passo === 1 && "delay-75",
                      passo === 2 && "delay-150",
                      ativa
                        ? "opacity-100"
                        : "opacity-40 group-hover:opacity-100",
                      passo === 0 &&
                        (ativa
                          ? "scale-y-[0.43]"
                          : "scale-y-[0.29] group-hover:scale-y-[0.43]"),
                      passo === 1 &&
                        (ativa
                          ? "scale-y-[0.71]"
                          : "scale-y-[0.43] group-hover:scale-y-[0.71]"),
                      passo === 2 &&
                        (ativa
                          ? "scale-y-100"
                          : "scale-y-[0.57] group-hover:scale-y-100"),
                      corDoPilar[item.pilar].preenchimento,
                    )}
                  />
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
