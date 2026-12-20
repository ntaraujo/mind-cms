import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarDays, Clock, FileText, PlayCircle } from "lucide-react";

import type { CursoResumo, Jornada } from "@mind/contrato";

import { cn } from "@/lib/utils";
import { Card, CardDescription, CardTitle } from "@/componentes/ui/card";
import { formatarDataCurta, formatarDuracao, plural } from "@/lib/formato";
import { BarraProgresso, EtiquetaJornada, corDoPilar } from "./pilar";

export interface AvancoCurso {
  readonly concluidas: number;
  readonly total: number;
}

const NOME_DO_TIPO = { texto: "texto", video: "vídeo", ao_vivo: "ao vivo" };

const descreverTipos = (tipos: CursoResumo["tipos"]): string => {
  const nomes = tipos.map((tipo) => NOME_DO_TIPO[tipo]);
  const lista =
    nomes.length === 1
      ? nomes.join("")
      : `${nomes.slice(0, -1).join(", ")} e ${nomes.slice(-1).join("")}`;
  return lista.charAt(0).toUpperCase() + lista.slice(1);
};

const NOME_DA_MODALIDADE = {
  online: "Live",
  presencial: "Sessão presencial",
  hibrido: "Encontro híbrido",
};

/** A live ou sessão presencial ligada ao curso, quando há uma agendada. */
export function EncontroLigado({
  encontro,
}: {
  encontro: NonNullable<CursoResumo["encontro"]>;
}) {
  return (
    <p className="inline-flex w-fit items-center gap-1.5 rounded-pilula bg-amarelo px-3 py-1 text-sm font-bold">
      <CalendarDays aria-hidden className="size-4" />
      {NOME_DA_MODALIDADE[encontro.modalidade]} em{" "}
      {formatarDataCurta(encontro.inicio)}
    </p>
  );
}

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
        {descreverTipos(curso.tipos)}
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
            "flex h-24 items-end p-5",
            corDoPilar[jornada.pilar].tom16,
          )}
        >
          <EtiquetaJornada
            pilar={jornada.pilar}
            nome={jornada.nome}
            tema={jornada.tema}
            className="bg-card"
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
          {curso.encontro === null ? null : (
            <EncontroLigado encontro={curso.encontro} />
          )}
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
