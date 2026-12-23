import { useEffect, useState } from "react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { LogOut, RefreshCw } from "lucide-react";

import type { QrSala, SessaoAoVivo } from "@mind/contrato";

import { EstadoVazio, TelaErro } from "@/componentes/estados";
import { QrDesenhado } from "@/componentes/qr";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { chamar } from "@/contrato/erros";
import { sessaoAcontecendo } from "@/lib/eventos";
import { formatarHora } from "@/lib/formato";
import { resultadoDe } from "@/lib/operacao-tela";
import { destinoDaConta } from "@/lib/papeis";
import { comPrazo } from "@/lib/prazo";

/**
 * A tela da sala, da equipe da plataforma: o QR que o aluno fotografa para
 * registrar presença. Mostra só as sessões presenciais que estão
 * acontecendo agora, e o QR troca sozinho quando a janela dele vence.
 */
export const Route = createFileRoute("/sala")({
  beforeLoad: async ({ context, location }) => {
    const sessao = await chamar(context.cliente.identidade.sessaoAtual());
    if (!sessao.ok && sessao.codigo === "NAO_AUTENTICADO") {
      throw redirect({ to: "/entrar", search: { voltarPara: location.href } });
    }
    if (!sessao.ok)
      return { acesso: { ok: false, erro: sessao.erro } } as const;
    // Só a plataforma usa a sala; as outras contas vão ao destino delas, que
    // sem o papel da plataforma nunca é esta tela.
    if (!sessao.valor.papeis.includes("plataforma")) {
      throw redirect({ to: destinoDaConta(sessao.valor.papeis) });
    }
    return { acesso: { ok: true } } as const;
  },
  loader: async ({ context: { cliente, acesso } }) => {
    // A falha da sessão chega à tela como valor, no lugar das sessões.
    if (!acesso.ok) return { ok: false, erro: acesso.erro } as const;
    // A falha de qualquer leitura chega à tela como valor, com a causa.
    const leitura = await resultadoDe(async () => {
      const agenda = await cliente.eventosAoVivo.agenda({});
      return Promise.all(
        agenda.map((evento) =>
          cliente.eventosAoVivo.detalhe({ eventoId: evento.id }),
        ),
      );
    });
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    const detalhes = leitura.valor;
    return {
      ok: true,
      sessoes: detalhes.flatMap((evento) =>
        evento.sessoes
          .filter((sessao) => sessao.sala !== null)
          .map((sessao) => ({ evento: evento.titulo, sessao })),
      ),
    } as const;
  },
  head: () => ({ meta: [{ title: "QR da sala · Trilhas" }] }),
  component: TelaSala,
});

type Leitura =
  | { readonly fase: "lendo" }
  | { readonly fase: "pronto"; readonly qr: QrSala }
  | { readonly fase: "falhou"; readonly motivo: string };

function QrDaSessao({ sessao }: { sessao: SessaoAoVivo }) {
  const { cliente } = Route.useRouteContext();
  const [leitura, setLeitura] = useState<Leitura>({ fase: "lendo" });
  const [pedido, setPedido] = useState(0);

  useEffect(() => {
    const controle = new AbortController();
    let troca: ReturnType<typeof setTimeout> | null = null;
    setLeitura({ fase: "lendo" });
    chamar(
      comPrazo(40_000, "Prazo excedido ao emitir o QR da sala.", (prazo) =>
        cliente.eventosAoVivo.qrSala(
          { sessaoId: sessao.id },
          { signal: AbortSignal.any([prazo, controle.signal]) },
        ),
      ),
    ).then(
      (resultado) => {
        if (controle.signal.aborted) return;
        if (!resultado.ok) {
          setLeitura({ fase: "falhou", motivo: resultado.mensagem });
          return;
        }
        setLeitura({ fase: "pronto", qr: resultado.valor });
        // O QR vence numa hora conhecida: busca o próximo nessa hora.
        const expiracao = Date.parse(resultado.valor.expiraEm);
        if (expiracao < Date.parse(sessao.fim)) {
          troca = setTimeout(
            () => setPedido((atual) => atual + 1),
            expiracao - Date.now(),
          );
        }
      },
      (erro: unknown) => {
        if (!controle.signal.aborted) {
          setLeitura({
            fase: "falhou",
            motivo: erro instanceof Error ? erro.message : String(erro),
          });
        }
      },
    );
    return () => {
      controle.abort();
      if (troca !== null) clearTimeout(troca);
    };
  }, [cliente, sessao.id, sessao.fim, pedido]);

  switch (leitura.fase) {
    case "lendo":
      return (
        <div className="aspect-square w-full max-w-96 rounded-quadro bg-muted" />
      );
    case "falhou":
      return (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="font-bold">
            Não conseguimos mostrar o QR: {leitura.motivo}
          </p>
          <Button variant="outline" onClick={() => setPedido((n) => n + 1)}>
            <RefreshCw aria-hidden />
            Tentar de novo
          </Button>
        </div>
      );
    case "pronto":
      return (
        <div className="flex flex-col items-center gap-3">
          <QrDesenhado
            codigo={leitura.qr.codigoQr}
            descricao={`QR de presença da sessão ${sessao.titulo}`}
            className="aspect-square w-full max-w-96 rounded-quadro"
          />
          <p className="text-sm text-muted-foreground">
            Troca às {formatarHora(leitura.qr.expiraEm)}.
          </p>
        </div>
      );
  }
}

function TelaSala() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <SalaCarregada sessoes={dados.sessoes} />;
}

function SalaCarregada({
  sessoes,
}: {
  sessoes: Extract<
    (typeof Route)["types"]["loaderData"],
    { ok: true }
  >["sessoes"];
}) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    const proximoLimite = sessoes
      .flatMap(({ sessao }) => [
        Date.parse(sessao.inicio),
        Date.parse(sessao.fim),
      ])
      .filter((limite) => limite > agora)
      .reduce((menor, limite) => Math.min(menor, limite), Infinity);
    if (proximoLimite === Infinity) return;
    const espera = Math.min(proximoLimite - Date.now(), 2_147_483_647);
    const temporizador = setTimeout(() => setAgora(Date.now()), espera);
    return () => clearTimeout(temporizador);
  }, [agora, sessoes]);

  const sessoesAtuais = sessoes.filter(({ sessao }) =>
    sessaoAcontecendo(sessao, new Date(agora)),
  );

  const sair = async () => {
    const resultado = await chamar(cliente.identidade.sair());
    if (!resultado.ok) {
      setErro(`Não conseguimos sair: ${resultado.mensagem}`);
      return;
    }
    await router.navigate({ to: "/entrar" });
  };

  return (
    <main className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-5 py-8 md:px-10 md:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <p className="rotulo">Equipe da plataforma</p>
          <h1 className="text-titulo-2 md:text-titulo-1">QR da sala</h1>
          <p className="leitura text-muted-foreground">
            Deixe esta tela aberta na sala. O aluno fotografa o QR pelo app para
            registrar presença.
          </p>
        </div>
        <Button variant="outline" onClick={() => void sair()}>
          <LogOut aria-hidden />
          Sair
        </Button>
      </header>
      {erro === null ? null : (
        <p
          role="alert"
          className="rounded-quadro bg-amarelo px-4 py-3 font-bold"
        >
          {erro}
        </p>
      )}
      {sessoesAtuais.length === 0 ? (
        <EstadoVazio titulo="Nenhuma sessão presencial agora" nivel="h2">
          O QR aparece aqui no horário de cada sessão presencial.
        </EstadoVazio>
      ) : (
        <ul className="grid gap-6 md:grid-cols-2">
          {sessoesAtuais.map(({ evento, sessao }) => (
            <li key={sessao.id}>
              <Card className="items-center gap-4 text-center md:p-8">
                <div className="flex flex-col gap-1">
                  <p className="rotulo">{evento}</p>
                  <h2 className="text-titulo-3">{sessao.sala}</h2>
                  <p className="text-sm text-muted-foreground">
                    {sessao.titulo} · até {formatarHora(sessao.fim)}
                  </p>
                </div>
                <QrDaSessao sessao={sessao} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
