import { createFileRoute } from "@tanstack/react-router";

import type { OrigemAuditoria, RegistroAuditoria } from "@mind/contrato";

import { CabecalhoTela } from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { Card } from "@/componentes/ui/card";
import { formatarDataCurta, formatarHora } from "@/lib/formato";

export const Route = createFileRoute("/plataforma/seguranca")({
  loader: ({ context: { cliente } }) => cliente.privacidade.lerAuditoria(),
  head: () => ({
    meta: [{ title: "Segurança e LGPD · Plataforma · Trilhas" }],
  }),
  component: TelaSeguranca,
});

const rotuloAcao: Readonly<Record<RegistroAuditoria["acao"], string>> = {
  leitura_sensivel: "Leitura sensível",
  acesso_negado: "Acesso negado",
  falha_remocao: "Falha na remoção de conta",
};

const rotuloOrigem: Readonly<Record<OrigemAuditoria, string>> = {
  rota_privacidade: "Rota de privacidade",
  composicao_privacidade: "Composição de privacidade",
  evento_dominio: "Evento de módulo",
};

function TabelaAuditoria({
  registros,
  titulo,
}: {
  registros: readonly RegistroAuditoria[];
  titulo: string;
}) {
  return (
    <Card className="overflow-x-auto p-0 md:p-0">
      <table className="w-full min-w-[640px] text-left text-sm">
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
              Conta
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
                {formatarDataCurta(registro.ocorridoEm)},{" "}
                {formatarHora(registro.ocorridoEm)}
              </td>
              <td className="px-5 py-3 font-bold">
                {rotuloAcao[registro.acao]}
              </td>
              <td className="px-5 py-3 text-xs break-all">
                {registro.recurso}
              </td>
              <td className="px-5 py-3 text-xs break-all">
                {registro.usuarioId === null
                  ? "Conta removida"
                  : registro.usuarioId}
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
  const { registros } = Route.useLoaderData();
  const negados = registros.filter(
    (registro) => registro.acao === "acesso_negado",
  );
  return (
    <div className="flex flex-col gap-8">
      <CabecalhoTela titulo="Segurança e LGPD">
        Toda leitura sensível e todo acesso negado ficam registrados. Esta
        leitura também entra no registro.
      </CabecalhoTela>

      <section className="flex flex-col gap-4" aria-labelledby="negados">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="negados" className="text-titulo-3">
            Acessos negados
          </h2>
          <p className="text-3xl font-black">{negados.length}</p>
        </div>
        {negados.length === 0 ? (
          <EstadoVazio titulo="Nenhum acesso negado">
            Quando alguém tenta abrir algo que o papel não permite, o pedido
            aparece aqui.
          </EstadoVazio>
        ) : (
          <TabelaAuditoria registros={negados} titulo="Acessos negados" />
        )}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="auditoria">
        <h2 id="auditoria" className="text-titulo-3">
          Auditoria
        </h2>
        {registros.length === 0 ? (
          <EstadoVazio titulo="Nenhum registro">
            Os registros de auditoria aparecem aqui, do mais recente ao mais
            antigo.
          </EstadoVazio>
        ) : (
          <TabelaAuditoria registros={registros} titulo="Auditoria" />
        )}
      </section>
    </div>
  );
}
