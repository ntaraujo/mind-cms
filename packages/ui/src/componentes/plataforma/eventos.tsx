import { Blend, Building2, Video, type LucideIcon } from "lucide-react";

import {
  type AulaId,
  type ClienteContrato,
  type CursoEditor,
  type CursoId,
  type Empresa,
  type EmpresaId,
  type Jornada,
  type JornadaId,
  type ModalidadeEvento,
  type Pilar,
} from "@mind/contrato";

import { corDoPilar } from "@/componentes/pilar";
import { Badge } from "@/componentes/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/componentes/ui/select";
import { Skeleton } from "@/componentes/ui/skeleton";
import { ToggleGroup } from "@/componentes/ui/toggle-group";
import { executar, type Resultado } from "@/lib/chamada";
import { rotuloModalidade } from "@/lib/eventos";
import { formatarDataCurta, formatarHora } from "@/lib/formato";
import { cn } from "@/lib/utils";

/**
 * Peças comuns às telas de Eventos ao vivo da equipe da plataforma: a
 * empresa escolhida no endereço, a modalidade com ícone, o bloco de data e
 * a escolha de jornada, curso e aula de uma sessão.
 */

/**
 * A empresa em que a equipe atua fica no endereço (`?empresa=`). O valor
 * fica como veio: a tela procura a empresa na lista, e um valor sem par
 * aparece como empresa não encontrada, em vez de cair na empresa da conta.
 */
export interface BuscaEmpresa {
  empresa?: string;
}

export const lerBuscaEmpresa = (
  search: Record<string, unknown>,
): BuscaEmpresa => {
  const empresa = search["empresa"];
  return empresa === undefined ? {} : { empresa: String(empresa) };
};

export const iconeModalidade: Readonly<Record<ModalidadeEvento, LucideIcon>> = {
  online: Video,
  presencial: Building2,
  hibrido: Blend,
};

export const ordemModalidades: readonly ModalidadeEvento[] = [
  "online",
  "presencial",
  "hibrido",
];

export function SeloModalidade({
  modalidade,
  escuro = false,
}: {
  modalidade: ModalidadeEvento;
  escuro?: boolean;
}) {
  const Icone = iconeModalidade[modalidade];
  return (
    <Badge
      variant="outline"
      className={cn(escuro && "border-cinza-200 text-light")}
    >
      <Icone aria-hidden />
      {rotuloModalidade[modalidade]}
    </Badge>
  );
}

/** A jornada em pílula com a cor dela; no fundo escuro, só o ponto colorido. */
export function ChipJornada({
  jornada,
  escuro = false,
}: {
  jornada: Jornada;
  escuro?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 w-fit shrink-0 items-center gap-2 rounded-pilula px-3 text-[0.8125rem] font-bold whitespace-nowrap",
        escuro
          ? "bg-cinza-300 text-light"
          : cn("text-foreground", corDoPilar[jornada.pilar].tom16),
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-2 rounded-redondo",
          corDoPilar[jornada.pilar].preenchimento,
        )}
      />
      {jornada.nome}
    </span>
  );
}

/** Escolha da modalidade em pílulas com ícone, para formulários. */
export function EscolhaModalidade({
  valor,
  aoEscolher,
  rotulo,
}: {
  valor: ModalidadeEvento;
  aoEscolher: (modalidade: ModalidadeEvento) => void;
  rotulo: string;
}) {
  return (
    <ToggleGroup
      type="single"
      aria-label={rotulo}
      value={valor}
      onValueChange={(escolhido) => {
        const modalidade = ordemModalidades.find((item) => item === escolhido);
        if (modalidade !== undefined) aoEscolher(modalidade);
      }}
      variant="outline"
      size="sm"
      spacing={2}
      className="flex-wrap justify-start"
      itens={ordemModalidades.map((modalidade) => {
        const Icone = iconeModalidade[modalidade];
        return {
          valor: modalidade,
          desabilitado: false,
          conteudo: (
            <>
              <Icone aria-hidden />
              {rotuloModalidade[modalidade]}
            </>
          ),
        };
      })}
    />
  );
}

/**
 * Troca de empresa. Poucas empresas cabem em pílulas lado a lado; muitas
 * viram uma lista de escolha.
 */
export function EscolhaEmpresa({
  empresas,
  atual,
  aoEscolher,
  desabilitada = false,
}: {
  empresas: readonly Empresa[];
  atual: EmpresaId | null;
  aoEscolher: (empresa: EmpresaId) => void;
  desabilitada?: boolean;
}) {
  const escolher = (valor: string) => {
    const empresa = empresas.find((item) => item.id === valor);
    if (empresa !== undefined && empresa.id !== atual) aoEscolher(empresa.id);
  };
  if (empresas.length <= 4) {
    return (
      <ToggleGroup
        type="single"
        aria-label="Empresa"
        value={atual === null ? "" : atual}
        onValueChange={escolher}
        disabled={desabilitada}
        variant="outline"
        size="sm"
        spacing={2}
        className="flex-wrap justify-start"

        itens={empresas.map((empresa) => ({
          valor: empresa.id,
          conteudo: <>{empresa.nome}</>,
          desabilitado: false,
        }))}
      />
    );
  }
  return (
    <Select
      value={atual === null ? "" : atual}
      onValueChange={escolher}
      disabled={desabilitada}
    >
      <SelectTrigger aria-label="Empresa" className="sm:max-w-xs">
        <SelectValue placeholder="Escolha a empresa" />
      </SelectTrigger>
      <SelectContent>
        {empresas.map((empresa) => (
          <SelectItem key={empresa.id} value={empresa.id}>
            {empresa.nome}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const diaDaSemana = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
const mes = new Intl.DateTimeFormat("pt-BR", { month: "short" });
const semPonto = (texto: string) => texto.replace(".", "");

/** A data em destaque do cartão: dia grande, mês e dia da semana. */
export function BlocoData({
  iso,
  pilar,
  escuro = false,
  className,
}: {
  iso: string;
  pilar: Pilar | null;
  escuro?: boolean;
  className?: string;
}) {
  const data = new Date(iso);
  return (
    <span
      className={cn(
        "flex w-[4.5rem] shrink-0 flex-col items-center justify-center rounded-quadro py-3 text-center",
        escuro
          ? "bg-cinza-300 text-light"
          : pilar === null
            ? "bg-muted"
            : corDoPilar[pilar].tom16,
        className,
      )}
    >
      <span className="text-xs font-bold tracking-[.04em] uppercase">
        {semPonto(diaDaSemana.format(data))}
      </span>
      <span className="text-numero font-black">{data.getDate()}</span>
      <span className="text-xs font-bold tracking-[.04em] uppercase">
        {semPonto(mes.format(data))}
      </span>
    </span>
  );
}

/** "19:00–20:30", ou com a data do fim quando passa de um dia. */
export const intervaloDeHoras = (inicio: string, fim: string) =>
  new Date(inicio).toDateString() === new Date(fim).toDateString()
    ? `${formatarHora(inicio)}–${formatarHora(fim)}`
    : `${formatarHora(inicio)} até ${formatarDataCurta(fim)}, ${formatarHora(fim)}`;

const doisDigitos = (numero: number) => String(numero).padStart(2, "0");

/** Data e hora locais de um instante, nos formatos dos campos do navegador. */
export const camposDoInstante = (iso: string) => {
  const data = new Date(iso);
  return {
    data: `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`,
    hora: `${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`,
  };
};

/** Data e hora dos campos, no fuso de quem preenche, como instante ISO. */
export const instanteDosCampos = (data: string, hora: string) => {
  if (data === "" || hora === "") return null;
  const instante = new Date(`${data}T${hora}`);
  return Number.isNaN(instante.getTime()) ? null : instante.toISOString();
};

const ordemPilar: Readonly<Record<Pilar, number>> = {
  flow: 0,
  focus: 1,
  mastery: 2,
};

export const ordenarJornadas = (jornadas: readonly Jornada[]) =>
  [...jornadas].sort((a, b) => ordemPilar[a.pilar] - ordemPilar[b.pilar]);

/** Jornadas em cartões com a cor de cada uma, para escolher uma. */
export function SeletorJornada({
  nome,
  jornadas,
  valor,
  aoEscolher,
}: {
  nome: string;
  jornadas: readonly Jornada[];
  valor: JornadaId | null;
  aoEscolher: (jornada: JornadaId) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {jornadas.map((jornada) => (
        <label
          key={jornada.id}
          className={cn(
            "flex min-h-14 cursor-pointer items-center gap-3 rounded-quadro border border-border px-4 py-3 font-bold transition-colors has-[:checked]:border-dark has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
            corDoPilar[jornada.pilar].tom8,
          )}
        >
          <input
            type="radio"
            name={nome}
            value={jornada.id}
            checked={valor === jornada.id}
            onChange={() => aoEscolher(jornada.id)}
            className="sr-only"
          />
          <span
            aria-hidden
            className={cn(
              "size-3 shrink-0 rounded-redondo",
              corDoPilar[jornada.pilar].preenchimento,
            )}
          />
          <span className="flex min-w-0 flex-col leading-tight">
            {jornada.nome}
            <span className="truncate text-xs font-medium text-muted-foreground">
              {jornada.tema}
            </span>
          </span>
        </label>
      ))}
    </div>
  );
}

/** Um curso publicado, como a sessão o liga. */
export interface CursoDaSessao {
  readonly id: CursoId;
  readonly titulo: string;
  readonly jornadaId: JornadaId;
}

/** A sessão liga o evento a uma aula publicada de um curso publicado. */
export const cursosPublicados = (
  cursos: readonly CursoEditor[],
): readonly CursoDaSessao[] =>
  cursos.flatMap((curso) =>
    curso.publicado === null
      ? []
      : [
          {
            id: curso.id,
            titulo: curso.publicado.titulo,
            jornadaId: curso.publicado.jornadaId,
          },
        ],
  );

export interface AulaDaSessao {
  readonly id: AulaId;
  readonly titulo: string;
  readonly modulo: string;
}

/** As aulas publicadas de um curso, na ordem dos módulos. */
export const lerAulasDoCurso = async (
  cliente: ClienteContrato,
  cursoId: CursoId,
): Promise<Resultado<readonly AulaDaSessao[]>> => {
  const modulos = await executar((signal) =>
    cliente.conteudoGestao.listarModulos({ cursoId }, { signal }),
  );
  if (!modulos.ok) return modulos;
  const ordenados = [...modulos.valor].sort((a, b) => a.posicao - b.posicao);
  const listas = await Promise.all(
    ordenados.map(async (modulo) => ({
      modulo,
      lista: await executar((signal) =>
        cliente.conteudoGestao.listarAulas({ moduloId: modulo.id }, { signal }),
      ),
    })),
  );
  const aulas: AulaDaSessao[] = [];
  for (const { modulo, lista } of listas) {
    if (!lista.ok) return lista;
    for (const aula of [...lista.valor].sort((a, b) => a.posicao - b.posicao)) {
      if (aula.publicada === null) continue;
      aulas.push({
        id: aula.id,
        titulo: aula.publicada.titulo,
        modulo: modulo.titulo,
      });
    }
  }
  return { ok: true, valor: aulas };
};

/** Esqueleto da lista e do detalhe enquanto a leitura chega. */
export function EsqueletoEventosPlataforma() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      <span className="sr-only" role="status">
        Carregando os eventos
      </span>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-5 w-full max-w-md" />
      </div>
      <Skeleton className="h-16 w-full rounded-cartao" />
      <div className="grid gap-3 md:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-36 rounded-cartao" />
        ))}
      </div>
    </div>
  );
}
