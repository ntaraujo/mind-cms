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
            <p className="px-2 text-xs font-bold tracking-[0.04em] text-muted-foreground uppercase">
              Módulo {modulo.posicao} · {modulo.titulo}
            </p>
            <ol className="flex flex-col">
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
                        "flex min-h-11 items-start gap-2 rounded-quadro px-2 py-2 text-sm transition-colors hover:bg-card",
                        atual && "bg-card font-bold",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "mt-0.5 grid size-4 shrink-0 place-items-center rounded-redondo",
                          feita
                            ? "bg-check"
                            : atual
                              ? "border-2 border-dark"
                              : "border-2 border-cinza-100",
                        )}
                      >
                        {feita ? (
                          <Check className="size-3 text-dark" strokeWidth={3} />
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
