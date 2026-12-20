import { useRef, useState } from "react";
import { createFileRoute, useBlocker } from "@tanstack/react-router";

import type {
  Empresa,
  RegistroAuditoriaPlataforma,
  ResumoPedidoTitular,
} from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Label } from "@/componentes/ui/label";
import { formatarDiaEHora } from "@/lib/formato";
import { comPrazo } from "@/lib/prazo";

export const Route = createFileRoute("/plataforma/seguranca")({
  loader: async ({ context: { cliente } }) => {
    const [empresas, pedidos] = await Promise.all([
      comPrazo(120_000, "Prazo da lista de empresas excedido", (signal) =>
        cliente.empresas.listar(undefined, { signal }),
      ),
      comPrazo(120_000, "Prazo da lista de pedidos excedido", (signal) =>
        cliente.privacidade.listarPedidosTitular({ estado: null }, { signal }),
      ),
    ]);
    return { empresas, pedidos: pedidos.pedidos };
  },
  component: Seguranca,
});

function Seguranca() {
  const { empresas, pedidos: pedidosCarregados } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const [pedidos, setPedidos] = useState(pedidosCarregados);
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [registros, setRegistros] = useState<
    readonly RegistroAuditoriaPlataforma[]
  >([]);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Error | null>(null);
  const emOperacao = useRef(false);
  useBlocker({
    shouldBlockFn: () => ocupado,
    enableBeforeUnload: ocupado,
  });

  async function carregarAuditoria(alvo: Empresa) {
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    try {
      const auditoria = await comPrazo(
        120_000,
        "Prazo de leitura da auditoria excedido",
        (signal) =>
          cliente.privacidade.lerAuditoria({ empresaId: alvo.id }, { signal }),
      );
      setEmpresa(alvo);
      setRegistros(auditoria.registros);
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      emOperacao.current = false;
      setOcupado(false);
    }
  }

  async function atender(pedido: ResumoPedidoTitular) {
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    try {
      const atendido = await comPrazo(
        120_000,
        "O navegador não recebeu resposta do atendimento no prazo; o resultado remoto permanece desconhecido.",
        (signal) =>
          cliente.privacidade.atenderPedidoTitular(
            { pedidoId: pedido.id },
            { signal },
          ),
      );
      setPedidos((atuais) =>
        atuais.map((item) =>
          item.id === atendido.id
            ? {
                ...item,
                estado: atendido.estado,
                atendidoEm: atendido.atendidoEm,
              }
            : item,
        ),
      );
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      emOperacao.current = false;
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-titulo-2">Segurança e LGPD</h1>
      {erro === null ? null : <p role="alert">{erro.message}</p>}
      {ocupado ? <p role="status">Aguarde a conclusão da operação.</p> : null}
      <section className="flex flex-col gap-4">
        <h2 className="text-titulo-3">Pedidos de titulares</h2>
        <p>Pedidos da empresa da sua conta.</p>
        {pedidos.length === 0 ? <p>Nenhum pedido.</p> : null}
        {pedidos.map((pedido) => (
          <Card key={pedido.id}>
            <p className="font-bold">
              {pedido.tipo} · {pedido.estado}
            </p>
            <p>
              Protocolo {pedido.id} · prazo {formatarDiaEHora(pedido.prazoEm)}
            </p>
            {pedido.estado === "aberto" ? (
              <Button
                disabled={ocupado}
                onClick={() => {
                  if (
                    window.confirm(
                      `Marcar o pedido ${pedido.id} como atendido?`,
                    )
                  )
                    void atender(pedido);
                }}
              >
                Marcar como atendido
              </Button>
            ) : null}
          </Card>
        ))}
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="text-titulo-3">Auditoria</h2>
        <Label htmlFor="empresa-auditoria">Empresa</Label>
        <select
          id="empresa-auditoria"
          value={empresa === null ? "" : empresa.id}
          disabled={ocupado}
          onChange={(e) => {
            const alvo = empresas.find((item) => item.id === e.target.value);
            if (alvo !== undefined) void carregarAuditoria(alvo);
          }}
        >
          <option value="">Escolha a empresa</option>
          {empresas.map((item) => (
            <option key={item.id} value={item.id}>
              {item.nome}
            </option>
          ))}
        </select>
        {empresa !== null && registros.length === 0 ? (
          <p>Nenhum registro para {empresa.nome}.</p>
        ) : null}
        {registros.map((registro) => (
          <Card key={registro.id}>
            <p className="font-bold">
              {registro.acao} · {registro.recurso}
            </p>
            <p>
              {registro.origem} · {formatarDiaEHora(registro.ocorridoEm)}
            </p>
          </Card>
        ))}
      </section>
    </div>
  );
}
