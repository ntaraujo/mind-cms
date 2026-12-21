import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";

import type { AulaId, CursoDetalhe, ProgressoCurso } from "@mind/contrato";

import { cn } from "@/lib/utils";

/**
 * O sumário do curso dentro da aula: módulos e aulas, a aula aberta marcada
 * e as concluídas com o visto, cada uma levando direto a ela.
 */
export function SumarioCurso({
  curso,
  progresso,
  aulaAtual,
}: {
  curso: CursoDetalhe;
  progresso: ProgressoCurso;
  aulaAtual: AulaId;
}) {
  const concluidas = new Set(
    progresso.aulas
      .filter((aula) => aula.situacao === "concluida")
      .map((aula) => aula.aulaId),
  );
  return (
    <nav aria-label={`Sumário de ${curso.titulo}`}>
      <ol className="flex flex-col gap-5">
        {curso.modulos.map((modulo) => (
          <li key={modulo.id} className="flex flex-col gap-1">
            <p className="px-2 text-sm font-bold text-muted-foreground">
              {modulo.posicao}. {modulo.titulo}
            </p>
            <ol className="flex flex-col gap-1">
              {modulo.aulas.map((aula) => {
                const atual = aula.id === aulaAtual;
                const feita = concluidas.has(aula.id);
                return (
                  <li key={aula.id}>
                    <Link
                      to="/aulas/$aulaId"
                      params={{ aulaId: aula.id }}
                      aria-current={atual ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-start gap-2 rounded-quadro px-2 py-2 text-sm transition-colors",
                        atual ? "bg-muted font-bold" : "hover:bg-muted/50",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "mt-0.5 grid size-4 shrink-0 place-items-center rounded-redondo",
                          feita
                            ? "bg-dark"
                            : atual
                              ? "border-2 border-coral"
                              : "border-2 border-cinza-100",
                        )}
                      >
                        {feita ? (
                          <Check
                            className="size-3 text-light"
                            strokeWidth={3}
                          />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1">{aula.titulo}</span>
                      {feita ? (
                        <span className="sr-only">(concluída)</span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * O sumário recolhido, como os índices em barrinhas: cada módulo é uma barra
 * mais longa, e as aulas dele vêm logo abaixo, mais curtas e recuadas. A aula
 * aberta fica em coral e mais longa; as concluídas, escuras; as que faltam,
 * claras. É só o desenho; os nomes e os links ficam no sumário que abre por
 * cima dela.
 */
export function FaixaSumario({
  curso,
  progresso,
  aulaAtual,
}: {
  curso: CursoDetalhe;
  progresso: ProgressoCurso;
  aulaAtual: AulaId;
}) {
  const concluidas = new Set(
    progresso.aulas
      .filter((aula) => aula.situacao === "concluida")
      .map((aula) => aula.aulaId),
  );
  return (
    <div
      aria-hidden
      className="flex w-11 cursor-default flex-col gap-3.5 py-3 pl-2 @[52rem]/aula:hidden"
    >
      {curso.modulos.map((modulo) => {
        const doModulo = modulo.aulas.some((aula) => aula.id === aulaAtual);
        const todas = modulo.aulas.every((aula) => concluidas.has(aula.id));
        return (
          <div key={modulo.id} className="flex flex-col gap-1.5">
            <span
              className={cn(
                "h-[3px] w-7 rounded-pilula",
                doModulo
                  ? "bg-foreground"
                  : todas
                    ? "bg-cinza-300"
                    : "bg-cinza-300/40",
              )}
            />
            {modulo.aulas.map((aula) => (
              <span
                key={aula.id}
                className={cn(
                  "ml-2 h-0.5 rounded-pilula",
                  aula.id === aulaAtual
                    ? "w-5 bg-coral"
                    : concluidas.has(aula.id)
                      ? "w-3.5 bg-cinza-300"
                      : "w-3.5 bg-cinza-300/25",
                )}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
