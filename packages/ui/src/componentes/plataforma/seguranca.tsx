import { useState, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  Ban,
  CircleCheck,
  CircleX,
  Eye,
  FileDown,
  MessageCircleQuestionMark,
  PenLine,
  RotateCw,
  UserX,
} from "lucide-react";

import type {
  CategoriaDadoPessoal,
  ContagemMascaramento,
  RegistroAuditoriaPlataforma,
  ResumoPedidoTitular,
  TipoPedidoTitular,
} from "@mind/contrato";

import { Definicao } from "@/componentes/cabecalho-painel";
import { Confirmar } from "@/componentes/plataforma/confirmar";
import { AvisoFalha, RotuloSecao } from "@/componentes/plataforma/estados";
import {
  fraseDoRegistro,
  nomeDaCategoria,
  quemRegistrou,
  tipoDoPedido,
  type TomDoRegistro,
} from "@/componentes/plataforma/textos-seguranca";
import { Badge } from "@/componentes/ui/badge";
import { Button } from "@/componentes/ui/button";
import { ToggleGroup } from "@/componentes/ui/toggle-group";
import { motivoDaFalha, type Falha, type Resultado } from "@/lib/chamada";
import type { FalhaDoContrato } from "@/lib/falha-do-contrato";
import {
  formatarDataCurta,
  formatarDiaEHora,
  formatarHora,
  plural,
} from "@/lib/formato";
import { cn } from "@/lib/utils";

const DIA_MS = 86_400_000;
const HORA_MS = 3_600_000;

/** Prazo perto de vencer: três dias ou menos. */
export const LIMITE_PERTO_MS = 3 * DIA_MS;
/** O período dos números de acessos negados. */
export const PERIODO_DIAS = 30;

const numero = new Intl.NumberFormat("pt-BR");

/* ------------------------------------------------------------------ */
/* Números do topo                                                     */
/* ------------------------------------------------------------------ */

export function Numero({
  rotulo,
  valor,
  detalhe,
  definicao,
  tom = "neutro",
}: {
  rotulo: string;
  valor: ReactNode;
  detalhe: ReactNode;
  definicao: ReactNode;
  tom?: "neutro" | "atencao" | "alerta";
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-cartao p-5",
        tom === "neutro" && "bg-card",
        tom === "atencao" && "bg-amarelo",
        tom === "alerta" && "bg-coral-16",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-bold">{rotulo}</p>
        <Definicao sobre={rotulo} className="-mt-1 -mr-2">
          {definicao}
        </Definicao>
      </div>
      <p className="text-numero font-black">{valor}</p>
      <p className="text-sm text-muted-foreground">{detalhe}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Prazos dos pedidos                                                  */
/* ------------------------------------------------------------------ */

export type SituacaoPrazo = "vencido" | "perto" | "folgado";

export const situacaoDoPrazo = (prazoEm: string, agora: number) => {
  const restante = Date.parse(prazoEm) - agora;
  if (restante < 0) return "vencido";
  if (restante <= LIMITE_PERTO_MS) return "perto";
  return "folgado";
};

const textoDoPrazo = (prazoEm: string, agora: number) => {
  const restante = Date.parse(prazoEm) - agora;
  if (restante < 0) {
    const dias = Math.floor(-restante / DIA_MS);
    if (dias === 0) return "Venceu há poucas horas";
    return `Venceu há ${plural(dias, "dia", "dias")}`;
  }
  if (restante < DIA_MS)
    return `Vence em ${plural(Math.max(1, Math.floor(restante / HORA_MS)), "hora", "horas")}`;
  if (restante < 2 * DIA_MS) return "Vence amanhã";
  return `Vence em ${plural(Math.floor(restante / DIA_MS), "dia", "dias")}`;
};

/* ------------------------------------------------------------------ */
/* Pedidos de titulares                                                */
/* ------------------------------------------------------------------ */

const iconeDoPedido: Readonly<Record<TipoPedidoTitular, typeof FileDown>> = {
  copia: FileDown,
  correcao: PenLine,
  exclusao: UserX,
  explicacao: MessageCircleQuestionMark,
};

type FiltroPedidos = "abertos" | "atendidos" | "todos";
const filtrosPedidos: readonly {
  readonly valor: FiltroPedidos;
  readonly rotulo: string;
}[] = [
  { valor: "abertos", rotulo: "Abertos" },
  { valor: "atendidos", rotulo: "Atendidos" },
  { valor: "todos", rotulo: "Todos" },
];

/** Abertos primeiro, do prazo mais curto ao mais longo; depois os atendidos. */
const ordenarPedidos = (pedidos: readonly ResumoPedidoTitular[]) =>
  [...pedidos].sort((a, b) => {
    if (a.estado !== b.estado) return a.estado === "aberto" ? -1 : 1;
    if (a.estado === "aberto") return a.prazoEm.localeCompare(b.prazoEm);
    return momentoDoAtendimento(b).localeCompare(momentoDoAtendimento(a));
  });

/** Atendidos do mais recente ao mais antigo; sem data, pela abertura. */
const momentoDoAtendimento = (pedido: ResumoPedidoTitular) =>
  pedido.atendidoEm === null ? pedido.criadoEm : pedido.atendidoEm;

const motivoDoAtendimento = (
  falha: Falha | FalhaDoContrato<"FALHA_REMOCAO_TITULAR">,
) => {
  switch (falha.codigo) {
    case "FALHA_REMOCAO_TITULAR":
      return "A remoção da conta não foi confirmada a tempo, então o pedido continua aberto e nada foi apagado pela metade. O registro da falha já está na auditoria. Você pode tentar atender de novo.";
    case "CONFLITO":
      return "Este pedido já foi atendido, talvez por outra pessoa da equipe. Atualize a fila para ver a situação de agora.";
    default:
      return motivoDaFalha("atender o pedido", falha);
  }
};

export function FilaDePedidos({
  pedidos,
  agora,
  atender,
}: {
  pedidos: readonly ResumoPedidoTitular[];
  agora: number;
  /** Atende no servidor; devolve a falha, ou `null` no sucesso. */
  atender: (
    pedido: ResumoPedidoTitular,
  ) => Promise<Resultado<unknown> | FalhaDoContrato<"FALHA_REMOCAO_TITULAR">>;
}) {
  const router = useRouter();
  const [filtro, setFiltro] = useState<FiltroPedidos>("abertos");
  const [atendendo, setAtendendo] = useState<ResumoPedidoTitular | null>(null);

  const abertos = pedidos.filter((pedido) => pedido.estado === "aberto");
  const visiveis = ordenarPedidos(
    pedidos.filter((pedido) =>
      filtro === "todos"
        ? true
        : filtro === "abertos"
          ? pedido.estado === "aberto"
          : pedido.estado === "atendido",
    ),
  );
  const [maisUrgente] = ordenarPedidos(abertos);

  return (
    <div className="flex flex-col gap-4">
      <ToggleGroup
        type="single"
        aria-label="Mostrar pedidos"
        value={filtro}
        onValueChange={(valor) => {
          const escolhido = filtrosPedidos.find((item) => item.valor === valor);
          if (escolhido !== undefined) setFiltro(escolhido.valor);
        }}
        variant="outline"
        size="sm"
        spacing={2}
        className="flex-wrap justify-start"

        itens={filtrosPedidos.map((item) => ({
          valor: item.valor,
          conteudo: (
            <>
              {item.rotulo}
              {item.valor === "abertos" ? ` (${abertos.length})` : null}
            </>
          ),
          desabilitado: false,
        }))}
      />

      {visiveis.length === 0 ? (
        <div className="flex flex-col items-start gap-2 rounded-quadro bg-background p-5">
          <CircleCheck aria-hidden className="size-6 text-check" />
          <p className="font-bold">
            {filtro === "abertos"
              ? "Nenhum pedido esperando atendimento."
              : filtro === "atendidos"
                ? "Nenhum pedido atendido ainda."
                : "Ninguém fez pedido de titular nesta empresa."}
          </p>
          <p className="text-sm text-muted-foreground">
            Quando alguém pede cópia, correção, exclusão ou explicação dos
            próprios dados, o pedido aparece aqui com o prazo legal.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {visiveis.map((pedido) => (
            <LinhaPedido
              key={pedido.id}
              pedido={pedido}
              agora={agora}
              principal={maisUrgente?.id === pedido.id}
              aoAtender={() => setAtendendo(pedido)}
            />
          ))}
        </ul>
      )}

      {atendendo === null ? null : (
        <Confirmar
          titulo={
            atendendo.tipo === "exclusao"
              ? "Excluir a conta e atender o pedido?"
              : `Marcar “${tipoDoPedido[atendendo.tipo].nome}” como atendido?`
          }
          descricao={
            <>
              {tipoDoPedido[atendendo.tipo].confirmacao}
              <span className="mt-2 block font-mono text-xs">
                Protocolo {atendendo.id}
              </span>
            </>
          }
          rotuloAcao={
            atendendo.tipo === "exclusao"
              ? "Excluir a conta"
              : "Marcar como atendido"
          }
          rotuloEnviando={
            atendendo.tipo === "exclusao" ? "Excluindo a conta…" : "Atendendo…"
          }
          perigosa={atendendo.tipo === "exclusao"}
          aoFechar={() => setAtendendo(null)}
          aoConfirmar={async () => {
            const resultado = await atender(atendendo);
            if (!resultado.ok) return motivoDoAtendimento(resultado);
            // Relê a fila e a auditoria do servidor: o atendimento também
            // gera registro de auditoria.
            await router.invalidate();
            return null;
          }}
        />
      )}
    </div>
  );
}

function LinhaPedido({
  pedido,
  agora,
  principal,
  aoAtender,
}: {
  pedido: ResumoPedidoTitular;
  agora: number;
  principal: boolean;
  aoAtender: () => void;
}) {
  const Icone = iconeDoPedido[pedido.tipo];
  const tipo = tipoDoPedido[pedido.tipo];
  const situacao =
    pedido.estado === "aberto" ? situacaoDoPrazo(pedido.prazoEm, agora) : null;
  return (
    <li
      className={cn(
        "flex flex-col gap-4 rounded-quadro p-4 sm:flex-row sm:items-start sm:p-5",
        situacao === "vencido"
          ? "bg-coral-8"
          : situacao === "perto"
            ? "bg-amarelo"
            : "bg-background",
      )}
    >
      <span
        aria-hidden
        className="grid size-11 shrink-0 place-items-center rounded-redondo bg-card"
      >
        <Icone className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-bold">{tipo.nome}</h3>
          {pedido.estado === "atendido" ? (
            <Badge variant="sucesso">Atendido</Badge>
          ) : situacao === "vencido" ? (
            <Badge variant="destructive">Prazo vencido</Badge>
          ) : situacao === "perto" ? (
            <Badge variant="aviso" className="bg-card">
              Perto de vencer
            </Badge>
          ) : null}
        </div>
        <p className="text-sm">{tipo.pedido}</p>
        <p className="text-sm text-muted-foreground">
          {pedido.estado === "aberto" ? (
            <>
              <span
                className={cn(
                  situacao !== "folgado" && "font-bold text-foreground",
                  situacao === "vencido" && "text-coral-escuro",
                )}
              >
                {textoDoPrazo(pedido.prazoEm, agora)}
              </span>{" "}
              · prazo {formatarDiaEHora(pedido.prazoEm)} · aberto em{" "}
              {formatarDataCurta(pedido.criadoEm)}
            </>
          ) : (
            <>
              Atendido em{" "}
              {pedido.atendidoEm === null
                ? "data não registrada"
                : formatarDiaEHora(pedido.atendidoEm)}{" "}
              · aberto em {formatarDataCurta(pedido.criadoEm)}
            </>
          )}
        </p>
        <p className="font-mono text-xs break-all text-muted-foreground">
          Protocolo {pedido.id}
        </p>
      </div>
      {pedido.estado === "aberto" ? (
        <Button
          variant={principal ? "default" : "outline"}
          className="w-full sm:w-auto"
          onClick={aoAtender}
        >
          {pedido.tipo === "exclusao" ? "Excluir e atender" : "Atender"}
        </Button>
      ) : null}
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Dados mascarados por tipo                                           */
/* ------------------------------------------------------------------ */

export function MascaradosPorTipo({
  contagens,
}: {
  contagens: readonly ContagemMascaramento[];
}) {
  const total = contagens.reduce((soma, item) => soma + item.quantidade, 0);
  const maior = Math.max(1, ...contagens.map((item) => item.quantidade));
  const ordenadas = [...contagens].sort(
    (a, b) =>
      b.quantidade - a.quantidade ||
      nomeDaCategoria[a.categoria].localeCompare(
        nomeDaCategoria[b.categoria],
        "pt-BR",
      ),
  );
  if (total === 0)
    return (
      <div className="flex flex-col gap-2 rounded-quadro bg-background p-5">
        <p className="font-bold">Nenhum dado pessoal mascarado ainda.</p>
        <p className="text-sm text-muted-foreground">
          Quando alguém escrever um CPF, e-mail, telefone ou outro dado pessoal
          para o tutor, o filtro tarja o dado antes do envio e a contagem
          aparece aqui. Só o número é guardado, nunca o dado.
        </p>
      </div>
    );
  return (
    <ul className="flex flex-col gap-3" aria-label="Dados mascarados por tipo">
      {ordenadas.map((item) => (
        <BarraCategoria
          key={item.categoria}
          categoria={item.categoria}
          quantidade={item.quantidade}
          fracao={item.quantidade / maior}
          parte={item.quantidade / total}
        />
      ))}
    </ul>
  );
}

function BarraCategoria({
  categoria,
  quantidade,
  fracao,
  parte,
}: {
  categoria: CategoriaDadoPessoal;
  quantidade: number;
  fracao: number;
  parte: number;
}) {
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-bold">{nomeDaCategoria[categoria]}</span>
        <span className="text-muted-foreground tabular-nums">
          {quantidade === 0 ? (
            "nenhum"
          ) : (
            <>
              <span className="font-bold text-foreground">
                {numero.format(quantidade)}
              </span>{" "}
              · {Math.round(parte * 100)}%
            </>
          )}
        </span>
      </div>
      <div className="h-3 overflow-hidden rounded-pilula bg-muted" aria-hidden>
        <div
          className="h-full rounded-pilula bg-foreground"
          style={{
            width: `${Math.max(quantidade === 0 ? 0 : 2, fracao * 100)}%`,
          }}
        />
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Linha do tempo de auditoria                                         */
/* ------------------------------------------------------------------ */

const iconeDoTom: Readonly<Record<TomDoRegistro, typeof Eye>> = {
  leitura: Eye,
  negado: Ban,
  falha: CircleX,
};

const fundoDoTom: Readonly<Record<TomDoRegistro, string>> = {
  leitura: "bg-muted",
  negado: "bg-coral-16",
  falha: "bg-amarelo",
};

const rotuloDoDia = (iso: string, agora: number) => {
  const dia = new Date(iso);
  dia.setHours(0, 0, 0, 0);
  const hoje = new Date(agora);
  hoje.setHours(0, 0, 0, 0);
  const diferenca = Math.round((hoje.getTime() - dia.getTime()) / DIA_MS);
  if (diferenca === 0) return "Hoje";
  if (diferenca === 1) return "Ontem";
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(iso));
};

export function LinhaDoTempo({
  registros,
  agora,
  limiteInicial,
  vazio,
}: {
  registros: readonly RegistroAuditoriaPlataforma[];
  agora: number;
  limiteInicial: number;
  vazio: ReactNode;
}) {
  const [limite, setLimite] = useState(limiteInicial);
  if (registros.length === 0) return <>{vazio}</>;
  const visiveis = registros.slice(0, limite);
  const dias: { rotulo: string; itens: RegistroAuditoriaPlataforma[] }[] = [];
  for (const registro of visiveis) {
    const rotulo = rotuloDoDia(registro.ocorridoEm, agora);
    const ultimo = dias.at(-1);
    if (ultimo !== undefined && ultimo.rotulo === rotulo)
      ultimo.itens.push(registro);
    else dias.push({ rotulo, itens: [registro] });
  }
  const restantes = registros.length - visiveis.length;
  return (
    <div className="flex flex-col gap-5">
      {dias.map((dia) => (
        <section key={dia.rotulo} className="flex flex-col gap-2">
          <RotuloSecao>{dia.rotulo}</RotuloSecao>
          <ol className="flex flex-col">
            {dia.itens.map((registro, indice) => (
              <ItemDoTempo
                key={registro.id}
                registro={registro}
                ultimo={indice === dia.itens.length - 1}
              />
            ))}
          </ol>
        </section>
      ))}
      {restantes > 0 ? (
        <Button
          variant="outline"
          className="self-start"
          onClick={() => setLimite((atual) => atual + limiteInicial)}
        >
          Mostrar mais {Math.min(restantes, limiteInicial)} · faltam {restantes}
        </Button>
      ) : null}
    </div>
  );
}

function ItemDoTempo({
  registro,
  ultimo,
}: {
  registro: RegistroAuditoriaPlataforma;
  ultimo: boolean;
}) {
  const { frase, tom } = fraseDoRegistro(registro);
  const Icone = iconeDoTom[tom];
  return (
    <li className="relative flex gap-3 pb-4 last:pb-0">
      {ultimo ? null : (
        <span
          aria-hidden
          className="absolute top-10 bottom-0 left-[1.0625rem] w-px bg-border"
        />
      )}
      <span
        aria-hidden
        className={cn(
          "relative grid size-9 shrink-0 place-items-center rounded-redondo",
          fundoDoTom[tom],
        )}
      >
        <Icone className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-1">
        <p className="font-bold">
          <span className="sr-only">
            {tom === "negado"
              ? "Acesso negado. "
              : tom === "falha"
                ? "Falha. "
                : "Leitura. "}
          </span>
          {frase}
        </p>
        <p className="text-sm text-muted-foreground">
          {quemRegistrou(registro.origem, registro.servico)} · às{" "}
          {formatarHora(registro.ocorridoEm)}
        </p>
        <p className="font-mono text-xs break-all text-muted-foreground">
          {registro.recurso}
        </p>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Seções e falhas                                                     */
/* ------------------------------------------------------------------ */

export function Secao({
  id,
  titulo,
  descricao,
  definicao,
  acao,
  children,
  className,
}: {
  id: string;
  titulo: string;
  descricao: ReactNode;
  definicao?: ReactNode;
  acao?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "flex min-w-0 flex-col gap-5 rounded-cartao bg-card p-5 md:p-6",
        className,
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-1">
            <h2 id={id} className="text-titulo-3">
              {titulo}
            </h2>
            {definicao === undefined ? null : (
              <Definicao sobre={titulo}>{definicao}</Definicao>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{descricao}</p>
        </div>
        {acao}
      </header>
      {children}
    </section>
  );
}

/** A leitura de uma seção falhou: diz o motivo e deixa ler de novo. */
export function FalhaDaSecao({ mensagem }: { mensagem: string }) {
  const router = useRouter();
  return (
    <div className="flex flex-col items-start gap-3">
      <AvisoFalha>{mensagem}</AvisoFalha>
      <Button variant="outline" onClick={() => void router.invalidate()}>
        <RotateCw aria-hidden />
        Ler de novo
      </Button>
    </div>
  );
}

export const motivoDaAuditoria = (
  falha:
    | Falha
    | FalhaDoContrato<"AUDITORIA_INDISPONIVEL" | "AUDITORIA_PRAZO_EXCEDIDO">,
) => {
  switch (falha.codigo) {
    case "AUDITORIA_INDISPONIVEL":
      return "A auditoria não respondeu agora. Os registros continuam guardados; só a leitura falhou.";
    case "AUDITORIA_PRAZO_EXCEDIDO":
      return "A auditoria demorou demais e a leitura foi interrompida. Os registros continuam guardados.";
    default:
      return motivoDaFalha("ler a auditoria", falha);
  }
};

export type LeituraDaAuditoria =
  | Resultado<{
      readonly registros: readonly RegistroAuditoriaPlataforma[];
    }>
  | FalhaDoContrato<"AUDITORIA_INDISPONIVEL" | "AUDITORIA_PRAZO_EXCEDIDO">;
