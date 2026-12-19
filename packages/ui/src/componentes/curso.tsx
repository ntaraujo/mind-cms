import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Clock, PlayCircle, FileText } from "lucide-react";

import type { CursoResumo, Jornada } from "@mind/contrato";

import { cn } from "@/lib/utils";
import { Card, CardDescription, CardTitle } from "@/componentes/ui/card";
import { formatarDuracao, plural } from "@/lib/formato";
import { BarraProgresso, EtiquetaJornada, corDoPilar } from "./pilar";

export interface AvancoCurso {
  readonly concluidas: number;
  readonly total: number;
}

const descreverFormatos = (formatos: CursoResumo["formatos"]): string => {
  const texto = formatos.includes("texto");
  const video = formatos.includes("video");
  if (texto && video) return "Texto e vídeo";
  return video ? "Vídeo" : "Texto";
};

export function MetaCurso({ curso }: { curso: CursoResumo }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <Clock aria-hidden className="size-4" />
        {formatarDuracao(curso.duracaoMinutos)}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <FileText aria-hidden className="size-4" />
        {plural(curso.totalAulas, "aula", "aulas")}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <PlayCircle aria-hidden className="size-4" />
        {descreverFormatos(curso.formatos)}
      </span>
    </p>
  );
}

export const rotuloAvanco = (avanco: AvancoCurso | null): string => {
  if (avanco === null || avanco.concluidas === 0) return "Não iniciado";
  if (avanco.concluidas === avanco.total) return "Concluído";
  return `${avanco.concluidas} de ${avanco.total} aulas`;
};

/** Cartão de curso: fundo chapado no tom da jornada, nada de degradê. */
export function CartaoCurso({
  curso,
  jornada,
  avanco,
  children,
  className,
}: {
  curso: CursoResumo;
  jornada: Jornada;
  avanco: AvancoCurso | null;
  children?: ReactNode;
  className?: string;
}) {
  const fracao = avanco === null ? 0 : avanco.concluidas / avanco.total;
  return (
    <Card
      asChild
      className={cn(
        "group relative gap-0 overflow-hidden p-0 transition-transform duration-200 ease-mind focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-dark hover:-translate-y-0.5 md:p-0",
        className,
      )}
    >
      <article>
        <div
          className={cn(
            "flex h-24 items-end justify-between p-5",
            corDoPilar[jornada.pilar].tom16,
          )}
        >
          <EtiquetaJornada
            pilar={jornada.pilar}
            nome={jornada.nome}
            tema={jornada.tema}
            className="bg-card"
          />
          <span
            aria-hidden
            className={cn(
              "size-10 rounded-redondo",
              corDoPilar[jornada.pilar].preenchimento,
            )}
          />
        </div>
        <div className="flex flex-1 flex-col gap-3 p-5">
          <CardTitle asChild>
            <h3>
              <Link
                to="/cursos/$cursoId"
                params={{ cursoId: curso.id }}
                className="outline-none after:absolute after:inset-0 after:content-['']"
              >
                {curso.titulo}
              </Link>
            </h3>
          </CardTitle>
          <CardDescription className="text-base">
            {curso.subtitulo}
          </CardDescription>
          <MetaCurso curso={curso} />
          {children}
          <div className="mt-auto flex flex-col gap-2 pt-2">
            <BarraProgresso
              fracao={fracao}
              pilar={jornada.pilar}
              rotulo={`Progresso em ${curso.titulo}`}
            />
            <p className="text-sm font-bold">{rotuloAvanco(avanco)}</p>
          </div>
        </div>
      </article>
    </Card>
  );
}
