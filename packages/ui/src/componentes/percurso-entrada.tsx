import { useEffect, useRef, useState } from "react";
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

/**
 * O mesmo 3D do cartão grande e dos pequenos. Cada cartão tem a própria
 * perspectiva, centrada nele, para a inclinação ir sempre para o mesmo lado.
 */
const inclinavel = cn(
  "transition-[transform,background-color] duration-300 ease-mind",
  "motion-safe:[transform:perspective(800px)_translate3d(var(--puxar-x,0px),var(--puxar-y,0px),var(--afundar,0px))_rotateX(var(--girar-x,0deg))_rotateY(var(--girar-y,0deg))]",
);

/**
 * O mouse é um dedo afundando um tecido que passa por baixo dos cartões: o
 * lado de cada cartão mais perto do mouse afunda e o tecido puxa o cartão na
 * direção do dedo, mesmo com o mouse fora do cartão, e menos quanto mais
 * longe. Entre dois cartões, os dois afundam e as bordas se aproximam.
 * Afundar encolhe o lado de perto na perspectiva, então o puxão tem de ser
 * maior que esse encolhimento para as bordas ainda chegarem mais perto.
 */
/** Até onde, em pixels, a pressão alcança um cartão. */
const ALCANCE = 150;
/** Quanto afunda, em pixels, o ponto do cartão mais perto do mouse. */
const PROFUNDIDADE = 14;
/** Parte disso que é do cartão inteiro; o resto vira inclinação. */
const AFUNDA_INTEIRO = 0.3;
/** Quanto o cartão escorrega na direção do mouse, em pixels, com o mouse na borda. */
const PUXAO = 8;
/** Inclinação máxima, para os cartões baixos não virarem demais. */
const INCLINACAO_MAXIMA = 9;

const graus = (radianos: number) => (radianos * 180) / Math.PI;

const limitarGraus = (valor: number) =>
  Math.min(INCLINACAO_MAXIMA, Math.max(-INCLINACAO_MAXIMA, valor));

/** Força da pressão num cartão: 1 em cima dele, caindo suave até o alcance. */
const forcaNaDistancia = (distancia: number) =>
  (1 + Math.cos(Math.PI * Math.min(1, distancia / ALCANCE))) / 2;

/** Afunda o cartão no ponto dele mais perto do mouse e o puxa para lá. */
const apertar = (alvo: HTMLElement, px: number, py: number) => {
  // Cartão escondido (telas pequenas) não tem tamanho e não tem o que inclinar.
  if (alvo.offsetWidth === 0 || alvo.offsetHeight === 0) return;
  // O centro não sai do lugar com a transformação e offsetWidth/offsetHeight
  // ignoram o 3D, então a caixa medida é a do cartão em repouso.
  const caixa = alvo.getBoundingClientRect();
  const metadeLargura = alvo.offsetWidth / 2;
  const metadeAltura = alvo.offsetHeight / 2;
  const centroX = caixa.left + caixa.width / 2;
  const centroY = caixa.top + caixa.height / 2;
  // Ponto do cartão mais perto do mouse, a partir do centro.
  const dx = Math.min(metadeLargura, Math.max(-metadeLargura, px - centroX));
  const dy = Math.min(metadeAltura, Math.max(-metadeAltura, py - centroY));
  const forca = forcaNaDistancia(
    Math.hypot(px - centroX - dx, py - centroY - dy),
  );
  const fundo = PROFUNDIDADE * forca;
  const inclinado = fundo * (1 - AFUNDA_INTEIRO);
  alvo.style.setProperty(
    "--puxar-x",
    `${((PUXAO * forca * dx) / metadeLargura).toFixed(2)}px`,
  );
  alvo.style.setProperty(
    "--puxar-y",
    `${((PUXAO * forca * dy) / metadeAltura).toFixed(2)}px`,
  );
  alvo.style.setProperty(
    "--afundar",
    `${(-fundo * AFUNDA_INTEIRO).toFixed(2)}px`,
  );
  // Gira para que o lado mais perto do mouse vá para dentro da tela:
  // rotateX positivo leva a base para a frente, rotateY positivo leva a
  // direita para trás.
  alvo.style.setProperty(
    "--girar-x",
    `${limitarGraus(-graus(Math.atan((inclinado * dy) / metadeAltura ** 2))).toFixed(2)}deg`,
  );
  alvo.style.setProperty(
    "--girar-y",
    `${limitarGraus(graus(Math.atan((inclinado * dx) / metadeLargura ** 2))).toFixed(2)}deg`,
  );
  if (forca > 0) posicionarLuz(alvo, centroX + dx, centroY + dy);
};

const soltar = (alvo: HTMLElement) => {
  alvo.style.setProperty("--puxar-x", "0px");
  alvo.style.setProperty("--puxar-y", "0px");
  alvo.style.setProperty("--afundar", "0px");
  alvo.style.setProperty("--girar-x", "0deg");
  alvo.style.setProperty("--girar-y", "0deg");
};

export function PercursoEntrada() {
  const [pilar, setPilar] = useState<Pilar>("flow");
  const [fixada, setFixada] = useState(false);
  const cartao = useRef<HTMLDivElement>(null);
  const pequenos = useRef(new Map<Pilar, HTMLLIElement>());

  // O mouse é ouvido na página toda, para o aperto chegar aos cartões antes
  // de o mouse entrar neles. Só mouse: no toque nada se inclina.
  useEffect(() => {
    const movimentoReduzido = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    const todos = () =>
      [cartao.current, ...pequenos.current.values()].flatMap((alvo) =>
        alvo === null ? [] : [alvo],
      );
    let quadro: number | null = null;
    const cancelarQuadro = () => {
      if (quadro !== null) cancelAnimationFrame(quadro);
      quadro = null;
    };
    const aoMover = (evento: PointerEvent) => {
      if (evento.pointerType !== "mouse" || movimentoReduzido.matches) return;
      const { clientX, clientY } = evento;
      cancelarQuadro();
      // Aplicado uma vez por quadro de animação.
      quadro = requestAnimationFrame(() => {
        quadro = null;
        for (const alvo of todos()) apertar(alvo, clientX, clientY);
      });
    };
    const aoSair = () => {
      cancelarQuadro();
      for (const alvo of todos()) soltar(alvo);
    };
    window.addEventListener("pointermove", aoMover);
    document.documentElement.addEventListener("mouseleave", aoSair);
    window.addEventListener("blur", aoSair);
    return () => {
      cancelarQuadro();
      window.removeEventListener("pointermove", aoMover);
      document.documentElement.removeEventListener("mouseleave", aoSair);
      window.removeEventListener("blur", aoSair);
    };
  }, []);
  const jornada = jornadas[pilar];
  const pausa = fixada ? "[animation-play-state:paused]" : "";

  return (
    <div className="flex w-full max-w-md flex-col gap-5 baixa:gap-4">
      <figure
        aria-label="Como é uma aula: aprender, aplicar e refletir, nas três jornadas"
        onPointerEnter={() => setFixada(true)}
        onPointerLeave={() => setFixada(false)}
      >
        <div
          ref={cartao}
          aria-hidden
          className={cn(
            "relative overflow-hidden rounded-cartao bg-cinza-300 p-5 shadow-flutuante baixa:p-4",
            inclinavel,
          )}
        >
          <span className={cn(luz, fixada && "opacity-100")} />
          {/* As três aulas ficam na mesma célula: a mais alta segura a altura,
              então trocar de jornada não mexe em nada em volta. */}
          <div className="relative grid *:[grid-area:1/1]">
            {ordem.map((chave) => (
              <AulaDaVitrine
                key={chave}
                jornada={jornadas[chave]}
                animar={false}
                pausa=""
                aoTerminar={() => undefined}
              />
            ))}
            <AulaDaVitrine
              key={pilar}
              jornada={jornada}
              animar
              pausa={pausa}
              aoTerminar={() => setPilar((atual) => seguinte[atual])}
            />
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
              ref={(no) => {
                if (no === null) pequenos.current.delete(chave);
                else pequenos.current.set(chave, no);
              }}
              onPointerLeave={() => setFixada(false)}
              className={cn(
                "group relative flex items-center gap-4 overflow-hidden rounded-quadro p-4 baixa:flex-col baixa:items-start baixa:gap-2 baixa:p-3",
                inclinavel,
                ativa ? "bg-cinza-300" : "bg-cinza-300/50",
              )}
            >
              <span
                aria-hidden
                className={cn(luz, "group-hover:opacity-100")}
              />
              {/* Tamanhos fixos: o hover só acende a cor, nada cresce nem anda. */}
              <span
                aria-hidden
                className={cn(
                  "relative h-12 w-2 shrink-0 rounded-pilula transition-opacity duration-300 ease-mind baixa:h-1.5 baixa:w-12",
                  ativa ? "opacity-100" : "opacity-50 group-hover:opacity-100",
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
                {(["h-3", "h-5", "h-7"] as const).map((altura) => (
                  <span
                    key={altura}
                    className={cn(
                      "w-1.5 rounded-pilula transition-opacity duration-300 ease-mind",
                      altura,
                      ativa
                        ? "opacity-100"
                        : "opacity-40 group-hover:opacity-100",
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

/** Uma aula da vitrine. Sem animar, serve só para reservar a altura. */
function AulaDaVitrine({
  jornada,
  animar,
  pausa,
  aoTerminar,
}: {
  jornada: JornadaVitrine;
  animar: boolean;
  pausa: string;
  aoTerminar: () => void;
}) {
  const cor = corDoPilar[jornada.pilar];
  return (
    <div
      aria-hidden={animar ? undefined : true}
      className={cn("flex flex-col gap-4 baixa:gap-3", !animar && "invisible")}
    >
      <div
        className={cn(
          "flex items-center justify-between gap-3",
          animar && "animate-revelar",
        )}
      >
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
      <div className={cn("flex flex-col gap-1", animar && "animate-revelar")}>
        <span className="truncate text-xs text-cinza-100">{jornada.curso}</span>
        <span className="truncate text-lg font-black tracking-[-0.025em]">
          {jornada.aula}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-pilula bg-dark">
        <div
          className={cn(
            "h-full origin-left rounded-pilula",
            animar && "animate-percurso-barra motion-reduce:animate-none",
            cor.preenchimento,
            pausa,
          )}
          onAnimationEnd={(evento) => {
            if (evento.target === evento.currentTarget) {
              aoTerminar();
            }
          }}
        />
      </div>
      <ol className="flex flex-col gap-2">
        {etapas.map(({ etapa, nome, Icone, atraso, marca }) => (
          <li
            key={nome}
            className={cn(
              "flex items-center gap-3 rounded-quadro bg-dark/60 p-3 baixa:py-2",
              animar && "animate-percurso-etapa motion-reduce:animate-none",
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
                "grid size-6 shrink-0 place-items-center rounded-redondo",
                animar && "animate-percurso-marca motion-reduce:animate-none",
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
  );
}
