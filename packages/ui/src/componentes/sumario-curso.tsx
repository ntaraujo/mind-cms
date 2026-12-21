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
 * O sumário recolhido: uma barrinha por aula, agrupadas por módulo, com a
 * aula aberta em destaque e as concluídas marcadas. É só o desenho; os nomes
 * e os links ficam no sumário que abre por cima dela.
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
      className="flex w-11 flex-col items-center gap-3 rounded-cartao bg-card py-4 @5xl/aula:hidden"
    >
      {curso.modulos.map((modulo) => (
        <div key={modulo.id} className="flex flex-col items-center gap-1.5">
          {modulo.aulas.map((aula) => (
            <span
              key={aula.id}
              className={cn(
                "h-1.5 rounded-pilula",
                aula.id === aulaAtual
                  ? "w-6 bg-coral"
                  : concluidas.has(aula.id)
                    ? "w-4 bg-dark"
                    : "w-4 bg-cinza-100",
              )}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
