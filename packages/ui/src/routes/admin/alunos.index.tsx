import { useState } from "react";
import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronRight, Search } from "lucide-react";

import type { MembroDaEmpresa, ProgressoDoAluno } from "@mind/contrato";

import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { Button } from "@/componentes/ui/button";
import { Progress } from "@/componentes/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/componentes/ui/select";
import { cn } from "@/lib/utils";
import { formatarDataCurta, plural } from "@/lib/formato";
import { resultadoDe } from "@/lib/operacao-tela";
import { TelaErro } from "@/componentes/estados";

export const Route = createFileRoute("/admin/alunos/")({
  loader: async ({ context: { cliente } }) => {
    // A falha de qualquer leitura chega à tela como valor, com a causa.
    const leitura = await resultadoDe(async () => {
      const membros = await cliente.identidade.membrosDaEmpresa();
      const alunos = membros
        .filter((membro) => membro.papeis.includes("aluno"))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      // Progresso é dono do avanço de cada pessoa; uma leitura por aluno, que
      // já volta junto da pessoa a que se refere.
      return Promise.all(
        alunos.map(async (aluno) => ({
          aluno,
          resumo: resumir(
            await cliente.progresso.doAluno({ usuarioId: aluno.usuarioId }),
          ),
        })),
      );
    });
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    return { ok: true, alunos: leitura.valor } as const;
  },
  head: () => ({ meta: [{ title: "Alunos · Painel da empresa" }] }),
  component: TelaAlunos,
});

export interface Resumo {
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

const POR_PAGINA = 20;
const TRINTA_DIAS = 30 * 86_400_000;

const ordens = ["nome", "progresso", "atividade"] as const;
type Ordem = (typeof ordens)[number];
const rotuloDaOrdem: Record<Ordem, string> = {
  nome: "Nome",
  progresso: "Menos progresso",
  atividade: "Mais tempo parado",
};

const situacoes = ["todos", "ativos", "parados", "sem-matricula"] as const;
type Situacao = (typeof situacoes)[number];
const rotuloDaSituacao: Record<Situacao, string> = {
  todos: "Todos",
  ativos: "Ativos em 30 dias",
  parados: "Parados há 30 dias",
  "sem-matricula": "Sem matrícula",
};

const fracao = (resumo: Resumo) =>
  resumo.totalAulas === 0 ? 0 : resumo.aulasConcluidas / resumo.totalAulas;

const naSituacao = (resumo: Resumo, situacao: Situacao, agora: number) => {
  const recente =
    resumo.ultimaAtividadeEm !== null &&
    agora - Date.parse(resumo.ultimaAtividadeEm) <= TRINTA_DIAS;
  switch (situacao) {
    case "todos":
      return true;
    case "ativos":
      return recente;
    case "parados":
      return resumo.cursos > 0 && !recente;
    case "sem-matricula":
      return resumo.cursos === 0;
  }
};

/** Colunas da lista: as mesmas no cabeçalho e em cada linha. */
const colunas =
  "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_8.5rem_1.25rem] md:items-center md:gap-6";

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
        className={cn(
          "grid gap-2 rounded-quadro px-4 py-4 transition-colors hover:bg-muted/50",
          colunas,
        )}
      >
        <span className="min-w-0">
          <span className="block truncate font-bold">{aluno.nome}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {aluno.cargo === null
              ? aluno.email
              : `${aluno.cargo} · ${aluno.email}`}
          </span>
        </span>
        {resumo.cursos === 0 ? (
          <span className="text-sm text-muted-foreground">
            Nenhuma matrícula
          </span>
        ) : (
          <span className="flex min-w-0 flex-col gap-1.5">
            <Progress
              value={Math.round(fracao(resumo) * 100)}
              aria-label={`${aluno.nome}: ${resumo.aulasConcluidas} de ${resumo.totalAulas} aulas`}
              className="h-1.5 bg-cinza-100 *:data-[slot=progress-indicator]:rounded-pilula *:data-[slot=progress-indicator]:bg-foreground"
            />
            <span className="text-sm text-muted-foreground">
              {resumo.aulasConcluidas} de{" "}
              {plural(resumo.totalAulas, "aula", "aulas")} ·{" "}
              {plural(resumo.cursos, "curso", "cursos")}
            </span>
          </span>
        )}
        <span className="text-sm text-muted-foreground">
          <span className="md:sr-only">Última atividade: </span>
          {resumo.ultimaAtividadeEm === null
            ? "Sem atividade"
            : formatarDataCurta(resumo.ultimaAtividadeEm)}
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
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <Alunos alunos={dados.alunos} />;
}

function Alunos({
  alunos,
}: {
  alunos: Extract<
    (typeof Route)["types"]["loaderData"],
    { ok: true }
  >["alunos"];
}) {
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("nome");
  const [situacao, setSituacao] = useState<Situacao>("todos");
  const [quantos, setQuantos] = useState(POR_PAGINA);
  const agora = Date.now();
  const termo = semAcento(busca.trim());
  const filtrados = alunos
    .filter(
      ({ aluno, resumo }) =>
        (termo.length === 0 ||
          semAcento(`${aluno.nome} ${aluno.email}`).includes(termo)) &&
        naSituacao(resumo, situacao, agora),
    )
    .sort((a, b) => {
      switch (ordem) {
        case "nome":
          return a.aluno.nome.localeCompare(b.aluno.nome, "pt-BR");
        case "progresso":
          return fracao(a.resumo) - fracao(b.resumo);
        case "atividade": {
          const quando = ({ resumo }: { resumo: Resumo }) => {
            const ultima = resumo.ultimaAtividadeEm;
            return ultima === null ? 0 : Date.parse(ultima);
          };
          return quando(a) - quando(b);
        }
      }
    });
  const visiveis = filtrados.slice(0, quantos);
  const mudar =
    <T,>(definir: (valor: T) => void) =>
    (valor: T) => {
      definir(valor);
      setQuantos(POR_PAGINA);
    };

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <CabecalhoPainel
        titulo="Alunos"
        descricao={`${plural(alunos.length, "pessoa estuda", "pessoas estudam")} pela empresa.`}
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <div className="flex flex-1 flex-col gap-2 md:max-w-sm">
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
              onChange={(evento) => mudar(setBusca)(evento.target.value)}
              className="pl-11"
              autoComplete="off"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:flex">
          <div className="flex flex-col gap-2">
            <Label htmlFor="situacao-aluno">Mostrar</Label>
            <Select
              value={situacao}
              onValueChange={(valor) => {
                const escolhida = situacoes.find((item) => item === valor);
                if (escolhida !== undefined) mudar(setSituacao)(escolhida);
              }}
            >
              <SelectTrigger id="situacao-aluno" className="md:w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {situacoes.map((item) => (
                  <SelectItem key={item} value={item}>
                    {rotuloDaSituacao[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ordem-aluno">Ordenar por</Label>
            <Select
              value={ordem}
              onValueChange={(valor) => {
                const escolhida = ordens.find((item) => item === valor);
                if (escolhida !== undefined) mudar(setOrdem)(escolhida);
              }}
            >
              <SelectTrigger id="ordem-aluno" className="md:w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ordens.map((item) => (
                  <SelectItem key={item} value={item}>
                    {rotuloDaOrdem[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <Card className="gap-0 p-2 md:p-4">
        <div
          aria-hidden
          className={cn(
            "hidden px-4 pb-2 text-xs font-bold tracking-[0.04em] text-muted-foreground uppercase md:grid",
            colunas,
          )}
        >
          <span>Pessoa</span>
          <span>Progresso</span>
          <span>Última atividade</span>
          <span />
        </div>
        {visiveis.length === 0 ? (
          <p className="px-4 py-6 text-muted-foreground">
            Ninguém nesse filtro.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {visiveis.map(({ aluno, resumo }) => (
              <LinhaAluno key={aluno.usuarioId} aluno={aluno} resumo={resumo} />
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between gap-3 px-4 pt-3 text-sm text-muted-foreground">
          <span role="status">
            {visiveis.length} de {plural(filtrados.length, "pessoa", "pessoas")}
          </span>
          {filtrados.length > visiveis.length ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setQuantos((atual) => atual + POR_PAGINA)}
            >
              Mostrar mais{" "}
              {Math.min(POR_PAGINA, filtrados.length - visiveis.length)}
            </Button>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
