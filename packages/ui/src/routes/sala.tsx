import { useEffect, useState } from "react";
import {
  Link,
  createFileRoute,
  redirect,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { ArrowLeft, LogOut, RefreshCw } from "lucide-react";

import type { EmpresaId, QrSala, SessaoAoVivo } from "@mind/contrato";

import { EstadoVazio } from "@/componentes/estados";
import { QrDesenhado } from "@/componentes/qr";
import { SeletorEmpresa } from "@/componentes/seletor-empresa";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import {
  enviarFormulario,
  motivoDaFalha,
  lerComPrazo,
} from "@/lib/envio-formulario";
import { empresaEscolhida, lerEmpresaAlvo } from "@/lib/empresa-alvo";
import { sessaoAcontecendo } from "@/lib/eventos";
import { formatarHora } from "@/lib/formato";
import { destinoDaConta } from "@/lib/papeis";

/**
 * A tela da sala, da equipe da plataforma: o QR que o aluno fotografa para
 * registrar presença. Mostra só as sessões presenciais que estão
 * acontecendo agora, e o QR troca sozinho quando a janela dele vence.
 */
export const Route = createFileRoute("/sala")({
  beforeLoad: async ({ context, location }) => {
    const sessao = await enviarFormulario((signal) =>
      context.cliente.identidade.sessaoAtual(undefined, { signal }),
    );
    if (!sessao.ok && sessao.codigo === "NAO_AUTENTICADO") {
      throw redirect({ to: "/entrar", search: { voltarPara: location.href } });
    }
    if (!sessao.ok) throw sessao.erro;
    // Só a plataforma usa a sala; as outras contas vão ao destino delas, que
    // sem o papel da plataforma nunca é esta tela.
    if (!sessao.valor.papeis.includes("plataforma")) {
      throw redirect({ to: destinoDaConta(sessao.valor.papeis) });
    }
  },
  validateSearch: lerEmpresaAlvo,
  loaderDeps: ({ search }) => ({ empresa: empresaEscolhida(search) }),
  loader: async ({ context: { cliente }, deps: { empresa } }) => {
    const empresas = await lerComPrazo((signal) =>
      cliente.empresas.listar(undefined, { signal }),
    );
    if (empresa === null) return { empresas, sessoes: [] };
    const agora = new Date();
    const agenda = await lerComPrazo((signal) =>
      cliente.eventosAoVivo.agenda({ empresaId: empresa }, { signal }),
    );
    const detalhes = await Promise.all(
      agenda.map((evento) =>
        lerComPrazo((signal) =>
          cliente.eventosAoVivo.detalhe(
            {
              empresaId: empresa,
              eventoId: evento.id,
            },
            { signal },
          ),
        ),
      ),
    );
    return {
      empresas,
      sessoes: detalhes.flatMap((evento) =>
        evento.sessoes
          .filter(
            (sessao) =>
              sessao.sala !== null && sessaoAcontecendo(sessao, agora),
          )
          .map((sessao) => ({ evento: evento.titulo, sessao })),
      ),
    };
  },
  head: () => ({ meta: [{ title: "QR da sala · Trilhas" }] }),
  component: TelaSala,
});

type Leitura =
  | { readonly fase: "lendo" }
  | { readonly fase: "pronto"; readonly qr: QrSala }
  | { readonly fase: "falhou"; readonly motivo: string };

function QrDaSessao({
  empresaId,
  sessao,
}: {
  empresaId: EmpresaId;
  sessao: SessaoAoVivo;
}) {
  const { cliente } = Route.useRouteContext();
  const [leitura, setLeitura] = useState<Leitura>({ fase: "lendo" });
  const [pedido, setPedido] = useState(0);

  useEffect(() => {
    let ativo = true;
    let troca: ReturnType<typeof setTimeout> | null = null;
    setLeitura({ fase: "lendo" });
    enviarFormulario((signal) =>
      cliente.eventosAoVivo.qrSala(
        { empresaId, sessaoId: sessao.id },
        { signal },
      ),
    ).then(
      (resultado) => {
        if (!ativo) return;
        if (!resultado.ok) {
          setLeitura({
            fase: "falhou",
            motivo:
              resultado.codigo === "SEM_RESPOSTA"
                ? resultado.mensagem
                : `Não conseguimos mostrar o QR: ${resultado.mensagem}`,
          });
          return;
        }
        setLeitura({ fase: "pronto", qr: resultado.valor });
        // O QR vence numa hora conhecida: busca o próximo nessa hora.
        const espera = Date.parse(resultado.valor.expiraEm) - Date.now();
        troca = setTimeout(() => setPedido((atual) => atual + 1), espera);
      },
      (erro: unknown) => {
        if (ativo) {
          setLeitura({
            fase: "falhou",
            motivo: `Não conseguimos mostrar o QR: ${erro instanceof Error ? erro.message : String(erro)}`,
          });
        }
      },
    );
    return () => {
      ativo = false;
      if (troca !== null) clearTimeout(troca);
    };
  }, [cliente, sessao.id, pedido]);

  switch (leitura.fase) {
    case "lendo":
      return (
        <div className="aspect-square w-full max-w-96 rounded-quadro bg-muted" />
      );
    case "falhou":
      return (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="font-bold">{leitura.motivo}</p>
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
  const { empresas, sessoes } = Route.useLoaderData();
  const empresa = empresaEscolhida(Route.useSearch());
  const navegar = useNavigate({ from: Route.fullPath });
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);

  const sair = async () => {
    const resultado = await enviarFormulario((signal) =>
      cliente.identidade.sair(undefined, { signal }),
    );
    if (!resultado.ok) {
      setErro(motivoDaFalha("sair", resultado));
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
        <div className="flex flex-wrap gap-2">
          <Link
            to="/plataforma"
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft aria-hidden />
            Painel da plataforma
          </Link>
          <Button variant="outline" onClick={() => void sair()}>
            <LogOut aria-hidden />
            Sair
          </Button>
        </div>
      </header>
      {erro === null ? null : (
        <p
          role="alert"
          className="rounded-quadro bg-amarelo px-4 py-3 font-bold"
        >
          {erro}
        </p>
      )}
      <SeletorEmpresa
        empresas={empresas}
        atual={empresa}
        aoEscolher={(escolhida) =>
          void navegar({ search: { empresa: escolhida } })
        }
      />
      {empresa === null ? (
        <EstadoVazio titulo="Escolha a empresa" nivel="h2">
          A sala mostra as sessões presenciais da empresa que organiza o evento.
        </EstadoVazio>
      ) : sessoes.length === 0 ? (
        <EstadoVazio titulo="Nenhuma sessão presencial agora" nivel="h2">
          O QR aparece aqui no horário de cada sessão presencial.
        </EstadoVazio>
      ) : (
        <ul className="grid gap-6 md:grid-cols-2">
          {sessoes.map(({ evento, sessao }) => (
            <li key={sessao.id}>
              <Card className="items-center gap-4 text-center md:p-8">
                <div className="flex flex-col gap-1">
                  <p className="rotulo">{evento}</p>
                  <h2 className="text-titulo-3">{sessao.sala}</h2>
                  <p className="text-sm text-muted-foreground">
                    {sessao.titulo} · até {formatarHora(sessao.fim)}
                  </p>
                </div>
                <QrDaSessao empresaId={empresa} sessao={sessao} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
