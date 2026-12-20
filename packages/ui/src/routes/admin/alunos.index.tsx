import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronRight, Search } from "lucide-react";

import type { MembroDaEmpresa, ProgressoDoAluno } from "@mind/contrato";

import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { formatarDataCurta, plural } from "@/lib/formato";

export const Route = createFileRoute("/admin/alunos/")({
  loader: async ({ context: { cliente } }) => {
    const membros = await cliente.identidade.membrosDaEmpresa();
    const alunos = membros
      .filter((membro) => membro.papeis.includes("aluno"))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    // Progresso é dono do avanço de cada pessoa; uma leitura por aluno.
    const progressos = await Promise.all(
      alunos.map((aluno) =>
        cliente.progresso.doAluno({ usuarioId: aluno.usuarioId }),
      ),
    );
    return { alunos, progressos };
  },
  head: () => ({ meta: [{ title: "Alunos · Painel da empresa" }] }),
  component: TelaAlunos,
});

interface Resumo {
  readonly cursos: number;
  readonly aulasConcluidas: number;
  readonly totalAulas: number;
  readonly ultimaAtividadeEm: string | null;
}

const resumir = (progresso: ProgressoDoAluno): Resumo => {
  const atividades = progresso.cursos
    .map((curso) => curso.ultimaAtividadeEm)
    .filter((data): data is string => data !== null)
    .sort();
  const ultima = atividades.at(-1);
  return {
    cursos: progresso.cursos.length,
    aulasConcluidas: progresso.cursos.reduce(
      (soma, curso) => soma + curso.aulasConcluidas,
      0,
    ),
    totalAulas: progresso.cursos.reduce(
      (soma, curso) => soma + curso.totalAulas,
      0,
    ),
    ultimaAtividadeEm: ultima === undefined ? null : ultima,
  };
};

const semAcento = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

function LinhaAluno({
  aluno,
  resumo,
}: {
  aluno: MembroDaEmpresa;
  resumo: Resumo;
}) {
  return (
    <li>
      <Link
        to="/admin/alunos/$usuarioId"
        params={{ usuarioId: aluno.usuarioId }}
        className="grid gap-1 rounded-quadro px-4 py-4 transition-colors hover:bg-background md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_auto] md:items-center md:gap-6"
      >
        <span className="min-w-0">
          <span className="block font-bold">{aluno.nome}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {aluno.cargo === null ? aluno.email : aluno.cargo}
          </span>
        </span>
        <span className="text-sm">
          {resumo.cursos === 0
            ? "Nenhuma matrícula"
            : `${plural(resumo.cursos, "curso", "cursos")} · ${resumo.aulasConcluidas} de ${plural(resumo.totalAulas, "aula", "aulas")}`}
        </span>
        <span className="text-sm text-muted-foreground">
          {resumo.ultimaAtividadeEm === null
            ? "Sem atividade"
            : `Ativo em ${formatarDataCurta(resumo.ultimaAtividadeEm)}`}
        </span>
        <ChevronRight
          aria-hidden
          className="hidden size-5 text-muted-foreground md:block"
        />
      </Link>
    </li>
  );
}

function TelaAlunos() {
  const { alunos, progressos } = Route.useLoaderData();
  const [busca, setBusca] = useState("");
  const resumos = new Map(
    progressos.map((progresso) => [progresso.usuarioId, resumir(progresso)]),
  );
  const termo = semAcento(busca.trim());
  const visiveis = alunos.filter(
    (aluno) =>
      termo.length === 0 ||
      semAcento(`${aluno.nome} ${aluno.email}`).includes(termo),
  );

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <header className="flex flex-col gap-3">
        <p className="rotulo">Equipe</p>
        <h1 className="text-titulo-2 md:text-titulo-1">Alunos</h1>
        <p className="leitura text-muted-foreground">
          {plural(alunos.length, "pessoa estuda", "pessoas estudam")} pela
          empresa. Abra uma pessoa para ver o progresso em cada curso, atribuir
          uma trilha obrigatória ou ver o app como ela vê.
        </p>
      </header>

      <div className="flex max-w-md flex-col gap-2">
        <Label htmlFor="busca-aluno">Buscar por nome ou e-mail</Label>
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="busca-aluno"
            type="search"
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            className="pl-11"
            autoComplete="off"
          />
        </div>
      </div>

      <Card className="gap-0 p-2 md:p-4">
        {visiveis.length === 0 ? (
          <p className="px-4 py-6 font-bold">
            Ninguém com esse nome ou e-mail.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {visiveis.map((aluno) => {
              const resumo = resumos.get(aluno.usuarioId);
              if (resumo === undefined) {
                throw new Error(`O progresso de ${aluno.nome} não voltou`);
              }
              return (
                <LinhaAluno
                  key={aluno.usuarioId}
                  aluno={aluno}
                  resumo={resumo}
                />
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
