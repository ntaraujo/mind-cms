import { Link, createFileRoute } from "@tanstack/react-router";
import { BellOff, CheckCheck, Settings2 } from "lucide-react";

import { EstadoVazio, TelaErro } from "@/componentes/estados";
import { ItemAviso, useAvisos } from "@/componentes/avisos";
import {
  useProjecaoNotificacoes,
  type ProjecaoNotificacoes,
} from "@/componentes/projecao-notificacoes";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { EsqueletoAvisos } from "@/componentes/esqueletos";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_aluno/notificacoes")({
  head: () => ({ meta: [{ title: "Avisos · Trilhas" }] }),
  pendingComponent: EsqueletoAvisos,
  component: TelaNotificacoes,
});

function TelaNotificacoes() {
  const projecaoNotificacoes = useProjecaoNotificacoes();
  if (projecaoNotificacoes === null) {
    return (
      <TelaErro
        error={
          new Error("Os avisos só existem dentro da área do aluno, com o menu.")
        }
      />
    );
  }
  return <Avisos projecaoNotificacoes={projecaoNotificacoes} />;
}

function Avisos({
  projecaoNotificacoes,
}: {
  projecaoNotificacoes: ProjecaoNotificacoes;
}) {
  const { cliente } = Route.useRouteContext();
  const avisos = useAvisos(cliente, projecaoNotificacoes);
  const { projecao, conexao, tentarNovamente } = projecaoNotificacoes;
  const naoLidas = avisos.itens.filter((item) => item.lidaEm === null).length;

  if (projecao.estado === "lendo") return <EsqueletoAvisos />;
  if (projecao.estado === "falhou")
    return (
      <div role="alert" className="flex flex-col items-start gap-3 pt-4">
        <p>Não conseguimos carregar os avisos: {projecao.falha}</p>
        <Button onClick={tentarNovamente}>Tentar de novo</Button>
      </div>
    );

  return (
    <div className="flex max-w-3xl flex-col gap-6 pt-4 md:pt-6">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-titulo-2 md:text-titulo-1">Avisos</h1>
          <p className="text-muted-foreground" role="status">
            {naoLidas === 0
              ? "Tudo lido."
              : `${naoLidas} ${naoLidas === 1 ? "aviso novo" : "avisos novos"}.`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1 pt-1 sm:gap-2">
          {naoLidas === 0 ? null : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void avisos.marcarTodas()}
              disabled={avisos.estaPendente({ tipo: "marcarTodas" })}
              title="Marcar todos como lidos"
              className="max-sm:w-11 max-sm:px-0"
            >
              <CheckCheck aria-hidden />
              <span className="sr-only sm:not-sr-only">
                Marcar todos como lidos
              </span>
            </Button>
          )}
          <Link
            to="/privacidade"
            hash="avisos"
            title="Preferências de avisos"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "max-sm:w-11 max-sm:px-0",
            )}
          >
            <Settings2 aria-hidden />
            <span className="sr-only sm:not-sr-only">Preferências</span>
          </Link>
        </div>
      </header>

      {conexao.estado === "ligada" ? null : (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-quadro bg-amarelo px-4 py-3"
        >
          <p>
            <span className="font-bold">
              Avisos novos não estão chegando agora.
            </span>{" "}
            {conexao.motivo}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={conexao.religar}
            className="shrink-0"
          >
            Reconectar
          </Button>
        </div>
      )}

      {avisos.itens.length === 0 ? (
        <>
          <EstadoVazio titulo="Nenhum aviso por enquanto">
            Encontros novos e lembretes de reflexão aparecem aqui assim que
            acontecem.
          </EstadoVazio>
          <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <BellOff aria-hidden className="size-4" />
            Você escolhe o que receber em Preferências.
          </p>
        </>
      ) : (
        <Card className="gap-1 p-2 md:p-2">
          <ul className="flex flex-col gap-1">
            {avisos.itens.map((notificacao) => (
              <li key={notificacao.id}>
                <ItemAviso
                  notificacao={notificacao}
                  ocupado={avisos.estaPendente({
                    tipo: "acaoRapida",
                    id: notificacao.id,
                  })}
                  marcando={avisos.estaPendente({
                    tipo: "marcarLida",
                    id: notificacao.id,
                  })}
                  aoAbrir={() => void avisos.marcarLida(notificacao)}
                  aoMarcarLida={() => void avisos.marcarLida(notificacao)}
                  aoAcaoRapida={() => void avisos.acaoRapida(notificacao)}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
