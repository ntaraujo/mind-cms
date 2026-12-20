import { useState } from "react";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { safe } from "@orpc/client";
import { LoaderCircle } from "lucide-react";

import type {
  OrigemAuditoria,
  RegistroAuditoriaPlataforma,
  ResumoPedidoTitular,
  TipoPedidoTitular,
} from "@mind/contrato";

import { Confirmar } from "@/componentes/confirmar";
import { CabecalhoTela } from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { SeletorEmpresa } from "@/componentes/seletor-empresa";
import { Badge } from "@/componentes/ui/badge";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { empresaEscolhida, lerEmpresaAlvo } from "@/lib/empresa-alvo";
import {
  enviarFormulario,
  motivoDaFalha,
  lerComPrazo,
} from "@/lib/envio-formulario";
import { formatarDataCurta, formatarHora } from "@/lib/formato";

type Auditoria =
  | { readonly fase: "sem_empresa" }
  | {
      readonly fase: "lida";
      readonly registros: readonly RegistroAuditoriaPlataforma[];
    }
  | { readonly fase: "falhou"; readonly motivo: string };

export const Route = createFileRoute("/plataforma/seguranca")({
  validateSearch: lerEmpresaAlvo,
  loaderDeps: ({ search }) => ({ empresa: empresaEscolhida(search) }),
  loader: async ({ context: { cliente }, deps: { empresa } }) => {
    const [empresas, pedidos] = await Promise.all([
      lerComPrazo((signal) => cliente.empresas.listar(undefined, { signal })),
      lerComPrazo((signal) =>
        cliente.privacidade.listarPedidosTitular({ estado: null }, { signal }),
      ),
    ]);
    let auditoria: Auditoria = { fase: "sem_empresa" };
    if (empresa !== null) {
      const [erro, saida] = await safe(
        lerComPrazo((signal) =>
          cliente.privacidade.lerAuditoria({ empresaId: empresa }, { signal }),
        ),
      );
      auditoria =
        erro === null
          ? { fase: "lida", registros: saida.registros }
          : { fase: "falhou", motivo: erro.message };
    }
    return { empresas, pedidos: pedidos.pedidos, auditoria };
  },
  head: () => ({
    meta: [{ title: "Segurança e LGPD · Plataforma · Trilhas" }],
  }),
  component: TelaSeguranca,
});

const rotuloAcao: Readonly<
  Record<RegistroAuditoriaPlataforma["acao"], string>
> = {
  leitura_sensivel: "Leitura sensível",
  acesso_negado: "Acesso negado",
  falha_remocao: "Falha na remoção de conta",
};

const rotuloOrigem: Readonly<Record<OrigemAuditoria, string>> = {
  rota_privacidade: "Rota de privacidade",
  composicao_privacidade: "Composição de privacidade",
  evento_dominio: "Evento de módulo",
  evento_chave_api: "Chave de API",
};

const rotuloPedido: Readonly<Record<TipoPedidoTitular, string>> = {
  copia: "Cópia dos dados",
  correcao: "Correção",
  exclusao: "Exclusão da conta",
  explicacao: "Explicação",
};

const quando = (iso: string) =>
  `${formatarDataCurta(iso)}, ${formatarHora(iso)}`;

function LinhaPedido({ pedido }: { pedido: ResumoPedidoTitular }) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const atrasado =
    pedido.estado === "aberto" && Date.parse(pedido.prazoEm) < Date.now();

  const atender = async () => {
    setEnviando(true);
    const resultado = await enviarFormulario((signal) =>
      cliente.privacidade.atenderPedidoTitular(
        { pedidoId: pedido.id },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) return motivoDaFalha("atender", resultado);
    await router.invalidate();
    return null;
  };

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-quadro bg-background px-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-bold">{rotuloPedido[pedido.tipo]}</p>
        <p className="text-sm text-muted-foreground">
          Protocolo <span className="break-all">{pedido.id}</span> · aberto em{" "}
          <span className="whitespace-nowrap">{quando(pedido.criadoEm)}</span>
        </p>
        <p className="text-sm">
          {pedido.atendidoEm === null
            ? `Prazo: ${quando(pedido.prazoEm)}`
            : `Atendido em ${quando(pedido.atendidoEm)}`}
        </p>
      </div>
      {pedido.estado === "atendido" ? (
        <Badge variant="sucesso">Atendido</Badge>
      ) : atrasado ? (
        <Badge variant="destructive">Prazo vencido</Badge>
      ) : (
        <Badge variant="aviso">Aberto</Badge>
      )}
      {pedido.estado === "aberto" ? (
        <Confirmar
          gatilho={
            <Button variant="outline" aria-disabled={enviando}>
              {enviando ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : null}
              Marcar como atendido
            </Button>
          }
          titulo={`Atender o pedido de ${rotuloPedido[pedido.tipo].toLowerCase()}?`}
          rotuloAcao="Atender pedido"
          aoConfirmar={atender}
        >
          {pedido.tipo === "exclusao"
            ? "A conta do titular é removida e não volta. O pedido só fica atendido depois que a remoção for confirmada."
            : "Confirme só depois de entregar ao titular o que ele pediu."}
        </Confirmar>
      ) : null}
    </li>
  );
}

function TabelaAuditoria({
  registros,
  titulo,
}: {
  registros: readonly RegistroAuditoriaPlataforma[];
  titulo: string;
}) {
  return (
    <Card className="overflow-x-auto p-0 md:p-0">
      <table className="w-full min-w-[560px] text-left text-sm">
        <caption className="sr-only">{titulo}</caption>
        <thead>
          <tr className="text-muted-foreground">
            <th scope="col" className="px-5 py-4 font-bold">
              Quando
            </th>
            <th scope="col" className="px-5 py-4 font-bold">
              O que
            </th>
            <th scope="col" className="px-5 py-4 font-bold">
              Recurso
            </th>
            <th scope="col" className="px-5 py-4 font-bold">
              Origem
            </th>
          </tr>
        </thead>
        <tbody>
          {registros.map((registro) => (
            <tr key={registro.id} className="border-t border-border">
              <td className="px-5 py-3 whitespace-nowrap">
                {quando(registro.ocorridoEm)}
              </td>
              <td className="px-5 py-3 font-bold">
                {rotuloAcao[registro.acao]}
              </td>
              <td className="px-5 py-3 text-xs break-all">
                {registro.recurso}
              </td>
              <td className="px-5 py-3">{rotuloOrigem[registro.origem]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function TelaSeguranca() {
  const { empresas, pedidos, auditoria } = Route.useLoaderData();
  const empresa = empresaEscolhida(Route.useSearch());
  const navegar = useNavigate({ from: Route.fullPath });
  const [soAbertos, setSoAbertos] = useState(true);
  const visiveis = soAbertos
    ? pedidos.filter((pedido) => pedido.estado === "aberto")
    : pedidos;

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoTela titulo="Segurança e LGPD">
        Pedidos dos titulares e o registro de toda leitura sensível e de todo
        acesso negado. Abrir esta tela também entra no registro.
      </CabecalhoTela>

      <section className="flex flex-col gap-4" aria-labelledby="pedidos">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pedidos" className="text-titulo-3">
            Pedidos de titulares
          </h2>
          <div className="flex gap-2" role="group" aria-label="Quais pedidos">
            <Button
              variant={soAbertos ? "default" : "outline"}
              aria-pressed={soAbertos}
              onClick={() => setSoAbertos(true)}
            >
              Abertos
            </Button>
            <Button
              variant={soAbertos ? "outline" : "default"}
              aria-pressed={!soAbertos}
              onClick={() => setSoAbertos(false)}
            >
              Todos
            </Button>
          </div>
        </div>
        <p className="leitura text-sm text-muted-foreground">
          Os pedidos aparecem pelo protocolo, sem o nome do titular. Por
          enquanto, esta lista mostra os pedidos da empresa da sua conta.
        </p>
        {visiveis.length === 0 ? (
          <EstadoVazio
            titulo={soAbertos ? "Nenhum pedido aberto" : "Nenhum pedido"}
          >
            Pedidos de cópia, correção, exclusão e explicação aparecem aqui com
            o prazo de cada um.
          </EstadoVazio>
        ) : (
          <ul className="flex flex-col gap-2">
            {visiveis.map((pedido) => (
              <LinhaPedido key={pedido.id} pedido={pedido} />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="auditoria">
        <h2 id="auditoria" className="text-titulo-3">
          Auditoria
        </h2>
        <SeletorEmpresa
          empresas={empresas}
          atual={empresa}
          aoEscolher={(escolhida) =>
            void navegar({ search: { empresa: escolhida } })
          }
        />
        {auditoria.fase === "sem_empresa" ? (
          <EstadoVazio titulo="Escolha a empresa">
            A auditoria é lida por empresa cliente.
          </EstadoVazio>
        ) : auditoria.fase === "falhou" ? (
          <p
            role="alert"
            className="rounded-quadro bg-amarelo px-4 py-3 font-bold"
          >
            Não conseguimos ler a auditoria: {auditoria.motivo}
          </p>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="text-lg font-black">Acessos negados</h3>
              <p className="text-3xl font-black">
                {
                  auditoria.registros.filter(
                    (registro) => registro.acao === "acesso_negado",
                  ).length
                }
              </p>
            </div>
            {auditoria.registros.some(
              (registro) => registro.acao === "acesso_negado",
            ) ? (
              <TabelaAuditoria
                registros={auditoria.registros.filter(
                  (registro) => registro.acao === "acesso_negado",
                )}
                titulo="Acessos negados"
              />
            ) : (
              <p className="text-muted-foreground">Nenhum acesso negado.</p>
            )}
            <h3 className="text-lg font-black">Todos os registros</h3>
            {auditoria.registros.length === 0 ? (
              <p className="text-muted-foreground">Nenhum registro.</p>
            ) : (
              <TabelaAuditoria
                registros={auditoria.registros}
                titulo="Auditoria"
              />
            )}
          </>
        )}
      </section>
    </div>
  );
}
