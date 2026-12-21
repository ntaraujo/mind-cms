import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  CalendarCheck,
  CalendarDays,
  Check,
  LoaderCircle,
  NotebookPen,
} from "lucide-react";

import type {
  CaixaNotificacoes,
  ClienteContrato,
  Notificacao,
  TipoNotificacao,
} from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import { chamar } from "@/contrato/erros";
import { formatarDataCurta } from "@/lib/formato";
import { TAMANHO_PAGINA, usePaginas } from "@/lib/paginacao";

const relativo = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });

/** Quando o aviso chegou, curto: "agora", "há 5 min", "ontem", "12 dez". */
export const quandoChegou = (iso: string): string => {
  const segundos = Math.round((Date.parse(iso) - Date.now()) / 1000);
  const passados = -segundos;
  if (passados < 60) return "agora";
  if (passados < 60 * 60)
    return relativo.format(Math.round(segundos / 60), "minute");
  if (passados < 24 * 60 * 60) {
    return relativo.format(Math.round(segundos / 3600), "hour");
  }
  if (passados < 7 * 24 * 60 * 60) {
    return relativo.format(Math.round(segundos / 86400), "day");
  }
  return formatarDataCurta(iso);
};

const ROTULO_DO_TIPO: Readonly<Record<TipoNotificacao, string>> = {
  evento: "Encontro",
  lembrete_reflexao: "Reflexão",
};

/**
 * Os avisos de uma lista e o que se faz com eles, pelo contrato. A lista
 * começa na primeira página da caixa e cresce com "Carregar mais"; a contagem
 * de não lidos é a da caixa inteira, não só do que está na tela.
 */
export const useAvisos = (
  cliente: ClienteContrato,
  primeira: CaixaNotificacoes,
) => {
  const lista = usePaginas(primeira, (cursor) =>
    cliente.notificacoes.caixa({ limite: TAMANHO_PAGINA, cursor }),
  );
  const [naoLidas, setNaoLidas] = useState(primeira.naoLidas);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const atualizarItem = (anterior: Notificacao, atualizada: Notificacao) => {
    lista.setItens((atuais) =>
      atuais.map((item) => (item.id === atualizada.id ? atualizada : item)),
    );
    if (anterior.lidaEm === null && atualizada.lidaEm !== null) {
      setNaoLidas((atual) => Math.max(0, atual - 1));
    }
  };

  const marcarLida = async (notificacao: Notificacao) => {
    if (notificacao.lidaEm !== null) return;
    const resultado = await chamar(
      cliente.notificacoes.marcarLida({ notificacaoId: notificacao.id }),
    );
    if (!resultado.ok) {
      setErro(`Não conseguimos marcar como lido: ${resultado.mensagem}`);
      return;
    }
    atualizarItem(notificacao, resultado.valor);
  };

  const acaoRapida = async (notificacao: Notificacao) => {
    setOcupado(notificacao.id);
    setErro(null);
    const resultado = await chamar(
      cliente.notificacoes.acaoRapida({ notificacaoId: notificacao.id }),
    );
    setOcupado(null);
    if (!resultado.ok) {
      setErro(`Não conseguimos confirmar a presença: ${resultado.mensagem}`);
      return;
    }
    atualizarItem(notificacao, resultado.valor);
  };

  /** Marca tudo e relê a primeira página, que já vem lida. */
  const marcarTodas = async () => {
    setOcupado("todas");
    setErro(null);
    const marcadas = await chamar(cliente.notificacoes.marcarTodasLidas());
    if (!marcadas.ok) {
      setOcupado(null);
      setErro(`Não conseguimos marcar como lidos: ${marcadas.mensagem}`);
      return;
    }
    const caixa = await chamar(
      cliente.notificacoes.caixa({ limite: TAMANHO_PAGINA, cursor: null }),
    );
    setOcupado(null);
    if (!caixa.ok) {
      setNaoLidas(marcadas.valor.naoLidas);
      setErro(
        `Marcamos tudo como lido, mas não conseguimos reler a lista: ${caixa.mensagem}`,
      );
      return;
    }
    lista.recomecar(caixa.valor);
    setNaoLidas(caixa.valor.naoLidas);
  };

  const receber = (nova: Notificacao) => {
    lista.setItens((atuais) => [nova, ...atuais]);
    if (nova.lidaEm === null) setNaoLidas((atual) => atual + 1);
  };

  return {
    itens: lista.itens,
    naoLidas,
    ocupado,
    erro,
    marcarLida,
    acaoRapida,
    marcarTodas,
    receber,
    paginas: lista,
  };
};

/** O link que cobre o aviso e leva ao destino dele. */
function LinkDoAviso({
  notificacao,
  aoAbrir,
  children,
}: {
  notificacao: Notificacao;
  aoAbrir: () => void;
  children: ReactNode;
}) {
  const classe =
    "outline-none after:absolute after:inset-0 after:rounded-quadro after:content-['']";
  switch (notificacao.destino.tipo) {
    case "evento":
      return (
        <Link
          to="/eventos/$eventoId"
          params={{ eventoId: notificacao.destino.eventoId }}
          className={classe}
          onClick={aoAbrir}
        >
          {children}
        </Link>
      );
    case "aula":
      return (
        <Link
          to="/aulas/$aulaId"
          params={{ aulaId: notificacao.destino.aulaId }}
          hash="refletir"
          className={classe}
          onClick={aoAbrir}
        >
          {children}
        </Link>
      );
    case "curso":
      return (
        <Link
          to="/cursos/$cursoId"
          params={{ cursoId: notificacao.destino.cursoId }}
          className={classe}
          onClick={aoAbrir}
        >
          {children}
        </Link>
      );
  }
}

/**
 * Um aviso: o cartão inteiro abre o destino e marca como lido. Não lido tem
 * um ponto de cor e o título mais forte. A única ação visível é a principal
 * (confirmar presença); marcar como lido fica num ícone discreto.
 */
export function ItemAviso({
  notificacao,
  ocupado,
  aoAbrir,
  aoMarcarLida,
  aoAcaoRapida,
}: {
  notificacao: Notificacao;
  ocupado: boolean;
  aoAbrir: () => void;
  aoMarcarLida: () => void;
  aoAcaoRapida: () => void;
}) {
  const nova = notificacao.lidaEm === null;
  const Icone = notificacao.tipo === "evento" ? CalendarDays : NotebookPen;
  return (
    <div className="relative flex gap-3 rounded-quadro p-3 transition-colors focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-dark hover:bg-cinza-50">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-redondo bg-cinza-50"
      >
        <Icone className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {nova ? (
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-redondo bg-coral-escuro"
            />
          ) : null}
          <span className="font-bold">{ROTULO_DO_TIPO[notificacao.tipo]}</span>
          <span aria-hidden>·</span>
          <time dateTime={notificacao.criadaEm}>
            {quandoChegou(notificacao.criadaEm)}
          </time>
        </div>
        <p className={nova ? "font-black" : "font-medium"}>
          <LinkDoAviso notificacao={notificacao} aoAbrir={aoAbrir}>
            {nova ? <span className="sr-only">Não lido: </span> : null}
            {notificacao.titulo}
          </LinkDoAviso>
        </p>
        <p className="text-sm text-muted-foreground">{notificacao.texto}</p>
        {notificacao.acaoRapida === null ? null : (
          <div className="relative z-10 pt-1">
            <Button size="sm" onClick={aoAcaoRapida} disabled={ocupado}>
              {ocupado ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : (
                <CalendarCheck aria-hidden />
              )}
              Confirmar presença
            </Button>
          </div>
        )}
      </div>
      {nova ? (
        <Button
          variant="ghost"
          size="icon"
          onClick={aoMarcarLida}
          aria-label={`Marcar como lido: ${notificacao.titulo}`}
          title="Marcar como lido"
          className="relative z-10 shrink-0 text-muted-foreground"
        >
          <Check aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}
