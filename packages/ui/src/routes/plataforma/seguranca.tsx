import { useState } from "react";
import { createFileRoute, useRouterState } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";

import type {
  ContagemMascaramento,
  Empresa,
  RegistroAuditoriaPlataforma,
  ResumoPedidoTitular,
} from "@mind/contrato";

import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import { EsqueletoPainel } from "@/componentes/esqueletos";
import { FalhaDaTela } from "@/componentes/plataforma/estados";
import {
  FalhaDaSecao,
  FilaDePedidos,
  LinhaDoTempo,
  MascaradosPorTipo,
  Numero,
  PERIODO_DIAS,
  Secao,
  motivoDaAuditoria,
  situacaoDoPrazo,
  type LeituraDaAuditoria,
} from "@/componentes/plataforma/seguranca";
import { Label } from "@/componentes/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/componentes/ui/select";
import { executar, motivoDaFalha, type Resultado } from "@/lib/chamada";
import { sessaoDaPlataforma } from "@/lib/sessao-plataforma";
import { ToggleGroup } from "@/componentes/ui/toggle-group";
import {
  executarComCodigos,
  type FalhaDoContrato,
} from "@/lib/falha-do-contrato";
import { plural } from "@/lib/formato";
import { cn } from "@/lib/utils";

const DIA_MS = 86_400_000;
const numero = new Intl.NumberFormat("pt-BR");

export const Route = createFileRoute("/plataforma/seguranca")({
  validateSearch: (search: Record<string, unknown>) => {
    const empresa = search["empresa"];
    return typeof empresa === "string" && empresa !== "" ? { empresa } : {};
  },
  loaderDeps: ({ search }) => ({
    empresa: search.empresa === undefined ? null : search.empresa,
  }),
  loader: async ({ context: { cliente, acesso }, deps }) => {
    // A guarda da área já conferiu a sessão nesta navegação.
    const sessao = sessaoDaPlataforma(acesso);
    const [empresas, pedidos] = await Promise.all([
      executar((signal) => cliente.empresas.listar(undefined, { signal })),
      executar((signal) =>
        cliente.privacidade.listarPedidosTitular({ estado: null }, { signal }),
      ),
    ]);
    if (!sessao.ok) return sessao;
    if (!empresas.ok) return empresas;
    const daSessao = empresas.valor.find(
      (empresa) => empresa.id === sessao.valor.empresaId,
    );
    const pedida =
      deps.empresa === null
        ? undefined
        : empresas.valor.find((empresa) => empresa.id === deps.empresa);
    const escolhida = pedida === undefined ? daSessao : pedida;
    if (escolhida === undefined)
      return {
        ok: true as const,
        valor: {
          empresas: empresas.valor,
          empresaDaSessao: sessao.valor.empresaId,
          escolhida: null,
          pedidos,
        },
      };
    const [auditoria, contagens] = await Promise.all([
      executarComCodigos(
        ["AUDITORIA_INDISPONIVEL", "AUDITORIA_PRAZO_EXCEDIDO"],
        (signal) =>
          cliente.privacidade.lerAuditoria(
            { empresaId: escolhida.id },
            { signal },
          ),
      ),
      executarComCodigos(["MASCARAMENTOS_INDISPONIVEIS"], (signal) =>
        cliente.privacidade.contagensMascaramento(
          { empresaId: escolhida.id },
          { signal },
        ),
      ),
    ]);
    return {
      ok: true as const,
      valor: {
        empresas: empresas.valor,
        empresaDaSessao: sessao.valor.empresaId,
        escolhida: {
          empresa: escolhida,
          auditoria,
          contagens,
          pedidoInvalido: deps.empresa !== null && pedida === undefined,
        },
        pedidos,
      },
    };
  },
  pendingComponent: EsqueletoPainel,
  head: () => ({ meta: [{ title: "Segurança e LGPD · Plataforma" }] }),
  component: TelaSeguranca,
});

function TelaSeguranca() {
  const leitura = Route.useLoaderData();
  if (!leitura.ok)
    return <FalhaDaTela titulo="a tela de segurança e LGPD" falha={leitura} />;
  return <Seguranca {...leitura.valor} />;
}

function Seguranca({
  empresas,
  empresaDaSessao,
  escolhida,
  pedidos,
}: {
  empresas: readonly Empresa[];
  empresaDaSessao: Empresa["id"];
  escolhida: {
    empresa: Empresa;
    auditoria: LeituraDaAuditoria;
    contagens:
      | Resultado<{ readonly contagens: readonly ContagemMascaramento[] }>
      | FalhaDoContrato<"MASCARAMENTOS_INDISPONIVEIS">;
    pedidoInvalido: boolean;
  } | null;
  pedidos: Resultado<{ readonly pedidos: readonly ResumoPedidoTitular[] }>;
}) {
  const navegar = Route.useNavigate();
  const { cliente } = Route.useRouteContext();
  const carregando = useRouterState({ select: (estado) => estado.isLoading });
  // Um instante só por leitura, para os prazos não mudarem entre linhas.
  const [agora] = useState(() => Date.now());

  const nomeDaSessao = empresas.find((item) => item.id === empresaDaSessao);

  const seletor = (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
      <Label htmlFor="empresa-seguranca" className="shrink-0">
        Empresa
      </Label>
      <Select
        value={escolhida === null ? undefined : escolhida.empresa.id}
        onValueChange={(valor) => {
          const alvo = empresas.find((item) => item.id === valor);
          if (alvo !== undefined)
            void navegar({ search: { empresa: alvo.id }, replace: true });
        }}
      >
        <SelectTrigger id="empresa-seguranca" className="w-full sm:w-72">
          <SelectValue placeholder="Escolha a empresa" />
        </SelectTrigger>
        <SelectContent>
          {empresas.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              {item.nome}
              {item.id === empresaDaSessao ? " · sua sessão" : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {carregando ? (
        <p role="status" className="text-sm text-muted-foreground">
          Carregando…
        </p>
      ) : null}
    </div>
  );

  const cabecalho = (
    <CabecalhoPainel
      titulo="Segurança e LGPD"
      descricao="Pedidos de titulares, dados protegidos pelo filtro e quem acessou o quê, por empresa."
    />
  );

  if (escolhida === null)
    return (
      <div className="flex flex-col gap-8">
        {cabecalho}
        {empresas.length === 0 ? null : seletor}
        <div className="flex flex-col items-start gap-3 rounded-cartao bg-card p-6">
          <ShieldCheck aria-hidden className="size-6" />
          <p className="font-bold">
            {empresas.length === 0
              ? "Ainda não há empresas cadastradas."
              : "Escolha uma empresa para ver a auditoria e os dados mascarados."}
          </p>
        </div>
      </div>
    );

  const { empresa, auditoria, contagens } = escolhida;
  const ehDaSessao = empresa.id === empresaDaSessao;
  const pedidosDaEmpresa = pedidos.ok
    ? pedidos.valor.pedidos.filter((pedido) => pedido.empresaId === empresa.id)
    : [];
  const abertos = pedidosDaEmpresa.filter(
    (pedido) => pedido.estado === "aberto",
  );
  const vencidos = abertos.filter(
    (pedido) => situacaoDoPrazo(pedido.prazoEm, agora) === "vencido",
  ).length;
  const perto = abertos.filter(
    (pedido) => situacaoDoPrazo(pedido.prazoEm, agora) === "perto",
  ).length;

  const registros: readonly RegistroAuditoriaPlataforma[] = auditoria.ok
    ? auditoria.valor.registros
    : [];
  const inicioPeriodo = agora - PERIODO_DIAS * DIA_MS;
  const negados = registros.filter(
    (registro) => registro.acao === "acesso_negado",
  );
  const negadosNoPeriodo = negados.filter(
    (registro) => Date.parse(registro.ocorridoEm) >= inicioPeriodo,
  ).length;
  const totalMascarado = contagens.ok
    ? contagens.valor.contagens.reduce(
        (soma, item) => soma + item.quantidade,
        0,
      )
    : null;

  const pedidosLegiveis = pedidos.ok && ehDaSessao;

  return (
    <div
      className={cn(
        "flex flex-col gap-8 transition-opacity",
        carregando && "opacity-60",
      )}
      aria-busy={carregando}
    >
      {cabecalho}
      {seletor}
      {escolhida.pedidoInvalido ? (
        <p className="text-sm text-muted-foreground">
          A empresa do endereço não existe mais; mostramos a empresa da sua
          sessão.
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Numero
          rotulo="Pedidos abertos"
          valor={pedidosLegiveis ? abertos.length : "—"}
          detalhe={
            pedidosLegiveis
              ? `${plural(pedidosDaEmpresa.length, "pedido", "pedidos")} no total`
              : pedidos.ok
                ? "Só na empresa da sua sessão"
                : "A fila não carregou"
          }
          definicao="Pedidos de cópia, correção, exclusão ou explicação que ainda esperam atendimento. A fila é a da empresa da sua sessão."
        />
        <Numero
          rotulo="Prazo vencendo"
          valor={pedidosLegiveis ? vencidos + perto : "—"}
          tom={
            !pedidosLegiveis
              ? "neutro"
              : vencidos > 0
                ? "alerta"
                : perto > 0
                  ? "atencao"
                  : "neutro"
          }
          detalhe={
            pedidosLegiveis
              ? vencidos > 0
                ? `${plural(vencidos, "já vencido", "já vencidos")} · ${perto} em até 3 dias`
                : `${plural(perto, "vence", "vencem")} em até 3 dias`
              : "Só na empresa da sua sessão"
          }
          definicao="Pedidos abertos cujo prazo legal já venceu ou vence em até 3 dias. O prazo conta da abertura do pedido."
        />
        <Numero
          rotulo="Acessos negados"
          valor={auditoria.ok ? negadosNoPeriodo : "—"}
          tom={auditoria.ok && negadosNoPeriodo > 0 ? "atencao" : "neutro"}
          detalhe={
            auditoria.ok
              ? `Nos últimos ${PERIODO_DIAS} dias · ${numero.format(negados.length)} no total`
              : "A auditoria não carregou"
          }
          definicao={`Tentativas de abrir algo sem permissão nesta empresa, nos últimos ${PERIODO_DIAS} dias. Toda negação vai para a auditoria.`}
        />
        <Numero
          rotulo="Dados mascarados"
          valor={totalMascarado === null ? "—" : numero.format(totalMascarado)}
          detalhe={
            totalMascarado === null
              ? "As contagens não carregaram"
              : "Desde o início, em todas as categorias"
          }
          definicao="Quantas vezes o filtro tarjou um dado pessoal antes de um texto sair para o provedor de IA. Guardamos só a contagem por tipo, nunca o dado."
        />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Secao
          id="pedidos-titulares"
          titulo="Pedidos de titulares"
          descricao={
            nomeDaSessao === undefined
              ? "Os pedidos da empresa da sua sessão."
              : `Os pedidos da ${nomeDaSessao.nome}, a empresa da sua sessão. O mais urgente vem primeiro.`
          }
          definicao="A LGPD dá a cada pessoa o direito de pedir cópia, correção, exclusão ou explicação dos próprios dados. Cada pedido tem prazo de resposta contado da abertura. A equipe vê só o protocolo, não quem pediu."
        >
          {!pedidos.ok ? (
            <FalhaDaSecao
              mensagem={motivoDaFalha("ler a fila de pedidos", pedidos)}
            />
          ) : !ehDaSessao ? (
            <div className="flex flex-col gap-2 rounded-quadro bg-background p-5">
              <p className="font-bold">
                Os pedidos da {empresa.nome} são atendidos na sessão dessa
                empresa.
              </p>
              <p className="text-sm text-muted-foreground">
                A fila mostra só a empresa em que você entrou
                {nomeDaSessao === undefined ? "" : ` (${nomeDaSessao.nome})`},
                porque atender um pedido mexe nos dados das pessoas dela. A
                auditoria e os dados mascarados abaixo já são da {empresa.nome}.
              </p>
            </div>
          ) : (
            <FilaDePedidos
              pedidos={pedidosDaEmpresa}
              agora={agora}
              atender={(pedido) =>
                executarComCodigos(["FALHA_REMOCAO_TITULAR"], (signal) =>
                  cliente.privacidade.atenderPedidoTitular(
                    { pedidoId: pedido.id },
                    { signal },
                  ),
                )
              }
            />
          )}
        </Secao>

        <div className="flex min-w-0 flex-col gap-6">
          <Secao
            id="mascarados-por-tipo"
            titulo="Dados mascarados por tipo"
            descricao={`O que o filtro de dados pessoais tarjou na ${empresa.nome}.`}
            definicao="O filtro roda no navegador e, sempre, no servidor, antes de qualquer texto ir para o provedor de IA. Cada barra é quantas vezes um dado daquele tipo foi tarjado."
          >
            {contagens.ok ? (
              <MascaradosPorTipo contagens={contagens.valor.contagens} />
            ) : (
              <FalhaDaSecao
                mensagem={
                  contagens.codigo === "MASCARAMENTOS_INDISPONIVEIS"
                    ? "As contagens de mascaramento não responderam agora. Os números continuam guardados; só a leitura falhou."
                    : motivoDaFalha("ler os dados mascarados", contagens)
                }
              />
            )}
          </Secao>

          <Secao
            id="acessos-negados"
            titulo="Acessos negados"
            descricao="Quem tentou abrir algo sem permissão, do mais recente ao mais antigo."
          >
            {auditoria.ok ? (
              <LinhaDoTempo
                registros={negados}
                agora={agora}
                limiteInicial={5}
                vazio={
                  <p className="rounded-quadro bg-background p-5 text-sm text-muted-foreground">
                    Nenhuma tentativa de acesso sem permissão nesta empresa.
                  </p>
                }
              />
            ) : (
              <FalhaDaSecao mensagem={motivoDaAuditoria(auditoria)} />
            )}
          </Secao>
        </div>
      </div>

      <Secao
        id="auditoria"
        titulo="Auditoria"
        descricao={`Toda leitura de dado sensível, todo acesso negado e toda falha de remoção na ${empresa.nome}. Abrir esta tela também fica registrado.`}
        definicao="A auditoria guarda o que foi acessado, como e quando. Ela não guarda o conteúdo lido. O identificador pequeno abaixo de cada linha é o nome técnico do recurso, para investigação."
      >
        {auditoria.ok ? (
          <AuditoriaFiltrada registros={registros} agora={agora} />
        ) : (
          <FalhaDaSecao mensagem={motivoDaAuditoria(auditoria)} />
        )}
      </Secao>
    </div>
  );
}

type FiltroAuditoria = "todos" | RegistroAuditoriaPlataforma["acao"];
const filtrosAuditoria: readonly {
  readonly valor: FiltroAuditoria;
  readonly rotulo: string;
}[] = [
  { valor: "todos", rotulo: "Tudo" },
  { valor: "leitura_sensivel", rotulo: "Leituras sensíveis" },
  { valor: "acesso_negado", rotulo: "Acessos negados" },
  { valor: "falha_remocao", rotulo: "Falhas de remoção" },
];

function AuditoriaFiltrada({
  registros,
  agora,
}: {
  registros: readonly RegistroAuditoriaPlataforma[];
  agora: number;
}) {
  const [filtro, setFiltro] = useState<FiltroAuditoria>("todos");
  const visiveis = registros.filter(
    (registro) => filtro === "todos" || registro.acao === filtro,
  );
  const contagem = (valor: FiltroAuditoria) =>
    valor === "todos"
      ? registros.length
      : registros.filter((registro) => registro.acao === valor).length;
  return (
    <div className="flex flex-col gap-5">
      <ToggleFiltros filtro={filtro} aoMudar={setFiltro} contagem={contagem} />
      <LinhaDoTempo
        key={filtro}
        registros={visiveis}
        agora={agora}
        limiteInicial={12}
        vazio={
          <p className="rounded-quadro bg-background p-5 text-sm text-muted-foreground">
            {filtro === "todos"
              ? "Nenhum registro de auditoria nesta empresa ainda."
              : "Nenhum registro deste tipo nesta empresa."}
          </p>
        }
      />
    </div>
  );
}

function ToggleFiltros({
  filtro,
  aoMudar,
  contagem,
}: {
  filtro: FiltroAuditoria;
  aoMudar: (filtro: FiltroAuditoria) => void;
  contagem: (filtro: FiltroAuditoria) => number;
}) {
  return (
    <ToggleGroup
      type="single"
      aria-label="Mostrar registros"
      value={filtro}
      onValueChange={(valor) => {
        const escolhido = filtrosAuditoria.find((item) => item.valor === valor);
        if (escolhido !== undefined) aoMudar(escolhido.valor);
      }}
      variant="outline"
      size="sm"
      spacing={2}
      className="flex-wrap justify-start"

      itens={filtrosAuditoria.map((item) => ({
        valor: item.valor,
        conteudo: (
          <>
            {item.rotulo} ({contagem(item.valor)})
          </>
        ),
        desabilitado: false,
      }))}
    />
  );
}
