import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  BellOff,
  CalendarCheck,
  CalendarDays,
  CheckCheck,
  LoaderCircle,
  NotebookPen,
} from "lucide-react";

import type { Notificacao } from "@mind/contrato";

import { EstadoVazio } from "@/componentes/estados";
import { useNotificacoesNovas } from "@/componentes/notificacoes";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { chamar } from "@/contrato/erros";
import { formatarDiaEHora } from "@/lib/formato";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_aluno/notificacoes")({
  loader: ({ context: { cliente } }) => cliente.notificacoes.caixa(),
  head: () => ({ meta: [{ title: "Avisos · Trilhas" }] }),
  component: TelaNotificacoes,
});

/** Abrir a notificação leva ao destino e a marca como lida. */
function Destino({
  notificacao,
  aoAbrir,
}: {
  notificacao: Notificacao;
  aoAbrir: () => void;
}) {
  const classe = buttonVariants({ variant: "outline", size: "sm" });
  switch (notificacao.destino.tipo) {
    case "evento":
      return (
        <Link
          to="/eventos/$eventoId"
          params={{ eventoId: notificacao.destino.eventoId }}
          className={classe}
          onClick={aoAbrir}
        >
          Ver encontro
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
          Refletir agora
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
          Ver curso
        </Link>
      );
  }
}

function TelaNotificacoes() {
  const caixa = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const [itens, setItens] = useState<readonly Notificacao[]>(caixa.itens);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const conexao = useNotificacoesNovas(cliente, (nova) =>
    setItens((atuais) => [nova, ...atuais]),
  );

  const marcarLida = async (notificacao: Notificacao) => {
    if (notificacao.lidaEm !== null) return;
    const resultado = await chamar(
      cliente.notificacoes.marcarLida({ notificacaoId: notificacao.id }),
    );
    if (!resultado.ok) {
      setErro(`Não conseguimos marcar como lida: ${resultado.mensagem}`);
      return;
    }
    setItens((atuais) =>
      atuais.map((item) =>
        item.id === resultado.valor.id
          ? { ...item, lidaEm: resultado.valor.lidaEm }
          : item,
      ),
    );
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
    setItens((atuais) =>
      atuais.map((item) =>
        item.id === resultado.valor.id
          ? {
              ...item,
              lidaEm:
                item.lidaEm === null ? resultado.valor.lidaEm : item.lidaEm,
              acaoRapida: resultado.valor.acaoRapida,
            }
          : item,
      ),
    );
  };

  const marcarTodas = async () => {
    setOcupado("todas");
    const resultado = await chamar(cliente.notificacoes.marcarTodasLidas());
    setOcupado(null);
    if (!resultado.ok) {
      setErro(`Não conseguimos marcar como lidas: ${resultado.mensagem}`);
      return;
    }
    setItens((atuais) => {
      const ids = new Set(resultado.valor.itens.map((item) => item.id));
      return [
        ...atuais.filter((item) => !ids.has(item.id)),
        ...resultado.valor.itens.map((atualizada) => {
          const item = atuais.find((atual) => atual.id === atualizada.id);
          return item === undefined
            ? atualizada
            : {
                ...item,
                lidaEm: item.lidaEm === null ? atualizada.lidaEm : item.lidaEm,
              };
        }),
      ];
    });
  };

  const naoLidas = itens.filter((item) => item.lidaEm === null).length;

  return (
    <div className="flex max-w-3xl flex-col gap-8 pt-4 md:pt-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="rotulo">Avisos</p>
          <h1 className="text-titulo-2 md:text-titulo-1">Notificações</h1>
          <p className="text-muted-foreground" role="status">
            {naoLidas === 0
              ? "Tudo lido."
              : `${naoLidas} ${naoLidas === 1 ? "aviso novo" : "avisos novos"}.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {naoLidas === 0 ? null : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void marcarTodas()}
              disabled={ocupado !== null}
            >
              <CheckCheck aria-hidden />
              Marcar todas como lidas
            </Button>
          )}
          <Link
            to="/privacidade"
            hash="avisos"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            Preferências
          </Link>
        </div>
      </header>

      {conexao.estado === "ligada" ? null : (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-quadro bg-amarelo px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <p>
            <span className="font-bold">
              Avisos novos não estão chegando agora.
            </span>{" "}
            {conexao.motivo}
          </p>
          <Button size="sm" variant="outline" onClick={conexao.religar}>
            Reconectar
          </Button>
        </div>
      )}

      {erro === null ? null : (
        <p
          role="alert"
          className="rounded-quadro bg-amarelo px-4 py-3 font-bold"
        >
          {erro}
        </p>
      )}

      {itens.length === 0 ? (
        <EstadoVazio titulo="Nenhum aviso por enquanto">
          Encontros novos e lembretes de reflexão aparecem aqui assim que
          acontecem.
        </EstadoVazio>
      ) : (
        <ul className="flex flex-col gap-3">
          {itens.map((notificacao) => {
            const Icone =
              notificacao.tipo === "evento" ? CalendarDays : NotebookPen;
            const nova = notificacao.lidaEm === null;
            return (
              <li key={notificacao.id}>
                <Card
                  className={cn(
                    "flex-row items-start gap-4",
                    nova && "outline-2 outline-coral-escuro",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-11 shrink-0 place-items-center rounded-redondo",
                      nova ? "bg-coral-16" : "bg-cinza-50",
                    )}
                  >
                    <Icone className="size-5" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-col gap-0.5">
                      <p className="font-bold">
                        {nova ? <span className="sr-only">Novo: </span> : null}
                        {notificacao.titulo}
                      </p>
                      <p className="text-sm">{notificacao.texto}</p>
                      <p className="text-xs text-muted-foreground first-letter:uppercase">
                        {formatarDiaEHora(notificacao.criadaEm)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {notificacao.acaoRapida === null ? null : (
                        <Button
                          size="sm"
                          onClick={() => void acaoRapida(notificacao)}
                          disabled={ocupado !== null}
                        >
                          {ocupado === notificacao.id ? (
                            <LoaderCircle
                              aria-hidden
                              className="animate-spin"
                            />
                          ) : (
                            <CalendarCheck aria-hidden />
                          )}
                          Confirmar presença
                        </Button>
                      )}
                      <Destino
                        notificacao={notificacao}
                        aoAbrir={() => void marcarLida(notificacao)}
                      />
                      {nova ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void marcarLida(notificacao)}
                        >
                          Marcar como lida
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {itens.length > 0 ? null : (
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <BellOff aria-hidden className="size-4" />
          Você escolhe o que receber em Preferências.
        </p>
      )}
    </div>
  );
}
