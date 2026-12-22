import { useEffect, useId, useState, type ReactNode } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Download, LoaderCircle, PencilLine, Trash2 } from "lucide-react";

import {
  finalidadeCheckinBemEstar,
  type Consentimento,
  type PreferenciasNotificacao,
  type TipoPedidoTitular,
} from "@mind/contrato";

import { PorQueEstouVendo } from "@/componentes/por-que";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/componentes/ui/dialog";
import { Switch } from "@/componentes/ui/switch";
import { chamar } from "@/contrato/erros";
import { comPrazo } from "@/lib/prazo";
import { juntarAoCatalogo } from "@/lib/catalogo";
import { formatarDataLonga, formatarDiaEHora } from "@/lib/formato";
import { executar as executarChamada } from "@/lib/chamada";
import { CarregarMais, TAMANHO_PAGINA, usePaginas } from "@/lib/paginacao";
import { EsqueletoConfiguracoes } from "@/componentes/esqueletos";
import { TelaErro } from "@/componentes/estados";
import { resultadoDe } from "@/lib/operacao-tela";

export const Route = createFileRoute("/_aluno/privacidade")({
  loader: async ({ context: { cliente, acesso }, parentMatchPromise }) => {
    // Sem a sessão, o layout do aluno mostra a falha no lugar desta tela.
    if (!acesso.ok) return { ok: false, erro: acesso.erro } as const;
    // O perfil do menu é lido pelo layout ao entrar nas telas do aluno.
    const { loaderData: perfilDoLayout } = await parentMatchPromise;
    if (perfilDoLayout === undefined || !perfilDoLayout.ok)
      return {
        ok: false,
        erro:
          perfilDoLayout === undefined
            ? new Error("O perfil do layout do aluno não foi carregado")
            : perfilDoLayout.erro,
      } as const;
    const perfil = perfilDoLayout.valor;
    const leitura = await resultadoDe(() =>
      comPrazo(40_000, "Prazo excedido ao carregar a privacidade", (signal) =>
        Promise.all([
          cliente.privacidade.minhaPrivacidade(undefined, { signal }),
          cliente.privacidade.meusPedidos(
            { limite: TAMANHO_PAGINA, cursor: null },
            { signal },
          ),
          cliente.recomendacao.perfilInicial(undefined, { signal }),
          cliente.notificacoes.preferencias(undefined, { signal }),
          cliente.recomendacao.inicio(undefined, { signal }),
          cliente.conteudo.catalogo(undefined, { signal }),
        ]),
      ),
    );
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    const [dados, pedidos, perfilInicial, preferencias, inicio, catalogo] =
      leitura.valor;
    return {
      ok: true,
      perfil,
      dados,
      pedidos,
      perfilInicial,
      preferencias,
      inicio,
      catalogo,
    } as const;
  },
  head: () => ({
    meta: [{ title: "Configurações e privacidade · Trilhas" }],
  }),
  pendingComponent: EsqueletoConfiguracoes,
  component: TelaPrivacidade,
});

const nomeDaFinalidade = (finalidade: string) =>
  finalidade === finalidadeCheckinBemEstar
    ? "Check-in de bem-estar"
    : finalidade;

const rotuloPedido: Readonly<Record<TipoPedidoTitular, string>> = {
  copia: "Cópia dos meus dados",
  correcao: "Correção de dados",
  exclusao: "Exclusão da conta e dos dados",
  explicacao: "Explicação de como meus dados são usados",
};

const rotuloPreferencia: Readonly<
  Record<keyof PreferenciasNotificacao, { titulo: string; detalhe: string }>
> = {
  evento: {
    titulo: "Encontros ao vivo",
    detalhe: "Novos encontros, presença confirmada e lembretes.",
  },
  lembrete_reflexao: {
    titulo: "Lembrete de reflexão",
    detalhe: "Depois de uma aula com “aplique isso”, perguntamos se deu certo.",
  },
  prioridade: {
    titulo: "Prioridades de aprendizado",
    detalhe: "Avisos sobre cursos priorizados para você.",
  },
};

function Secao({
  id,
  titulo,
  descricao,
  children,
}: {
  id: string;
  titulo: string;
  descricao: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-lg font-black tracking-[-0.02em]">
          {titulo}
        </h2>
        <p className="leitura text-sm text-muted-foreground">{descricao}</p>
      </div>
      {children}
    </section>
  );
}

function LinhaInterruptor({
  titulo,
  detalhe,
  marcado,
  ocupado,
  aoMudar,
}: {
  titulo: string;
  detalhe: string;
  marcado: boolean;
  ocupado: boolean;
  aoMudar: (valor: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-h-16 items-center justify-between gap-4 py-2">
      <label htmlFor={id} className="flex cursor-pointer flex-col">
        <span className="font-bold">{titulo}</span>
        <span className="text-sm text-muted-foreground">{detalhe}</span>
      </label>
      <Switch
        id={id}
        checked={marcado}
        disabled={ocupado}
        onCheckedChange={aoMudar}
      />
    </div>
  );
}

function TelaPrivacidade() {
  const carga = Route.useLoaderData();
  if (!carga.ok) return <TelaErro error={carga.erro} />;
  return <PrivacidadeCarregada carga={carga} />;
}

function PrivacidadeCarregada({
  carga,
}: {
  carga: Extract<(typeof Route)["types"]["loaderData"], { ok: true }>;
}) {
  const {
    perfil,
    dados,
    pedidos,
    perfilInicial,
    preferencias: preferenciasIniciais,
    inicio,
    catalogo,
  } = carga;
  const { cliente } = Route.useRouteContext();
  const listaPedidos = usePaginas(pedidos, (cursor) =>
    executarChamada((signal) =>
      cliente.privacidade.meusPedidos(
        { limite: TAMANHO_PAGINA, cursor },
        { signal },
      ),
    ),
  );
  const [preferencias, setPreferencias] = useState(preferenciasIniciais);
  const [consentimentos, setConsentimentos] = useState(dados.consentimentos);
  useEffect(
    () => setPreferencias(preferenciasIniciais),
    [preferenciasIniciais],
  );
  useEffect(
    () => setConsentimentos(dados.consentimentos),
    [dados.consentimentos],
  );
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);

  const executar = async (
    chave: string,
    acao: () => Promise<{ ok: true } | { ok: false; mensagem: string }>,
    sucesso: string,
  ) => {
    setOcupado(chave);
    setErro(null);
    setAviso(null);
    const resultado = await acao();
    setOcupado(null);
    if (!resultado.ok) {
      setErro(resultado.mensagem);
      return;
    }
    setAviso(sucesso);
  };

  const mudarConsentimento = (consentimento: Consentimento, valor: boolean) =>
    void executar(
      `consentimento:${consentimento.finalidade}`,
      async () => {
        const resultado = await chamar(
          comPrazo(
            40_000,
            "Prazo excedido ao registrar consentimento",
            (signal) =>
              cliente.privacidade.registrarConsentimento(
                {
                  finalidade: consentimento.finalidade,
                  decisao: valor ? "concedido" : "revogado",
                },
                { signal },
              ),
          ),
        );
        if (!resultado.ok)
          return {
            ok: false,
            mensagem: `Não conseguimos registrar: ${resultado.mensagem}`,
          };
        setConsentimentos((atuais) =>
          atuais.map((item) =>
            item.finalidade === resultado.valor.finalidade
              ? resultado.valor
              : item,
          ),
        );
        return { ok: true };
      },
      valor
        ? `Consentimento para ${nomeDaFinalidade(consentimento.finalidade)} concedido.`
        : `Consentimento para ${nomeDaFinalidade(consentimento.finalidade)} revogado. As respostas novas deixam de ser guardadas.`,
    );

  const mudarPreferencia = (
    chave: keyof PreferenciasNotificacao,
    valor: boolean,
  ) =>
    void executar(
      `preferencia:${chave}`,
      async () => {
        const resultado = await chamar(
          comPrazo(40_000, "Prazo excedido ao salvar preferências", (signal) =>
            cliente.notificacoes.ajustarPreferencias(
              { ...preferencias, [chave]: valor },
              { signal },
            ),
          ),
        );
        if (!resultado.ok)
          return {
            ok: false,
            mensagem: `Não conseguimos salvar: ${resultado.mensagem}`,
          };
        setPreferencias(resultado.valor);
        return { ok: true };
      },
      "Preferências de aviso salvas.",
    );

  const pedir = (tipo: TipoPedidoTitular) =>
    void executar(
      `pedido:${tipo}`,
      async () => {
        const resultado = await chamar(
          comPrazo(40_000, "Prazo excedido ao registrar o pedido", (signal) =>
            cliente.privacidade.criarPedidoTitular({ tipo }, { signal }),
          ),
        );
        if (!resultado.ok)
          return {
            ok: false,
            mensagem: `Não conseguimos abrir o pedido: ${resultado.mensagem}`,
          };
        listaPedidos.setItens((atuais) => [
          resultado.valor,
          ...atuais.filter((pedido) => pedido.id !== resultado.valor.id),
        ]);
        return { ok: true };
      },
      `Pedido aberto: ${rotuloPedido[tipo]}. O prazo aparece na lista abaixo.`,
    );

  // Cada item do Início junto do curso que ele cita, como a tela o mostra.
  const itensExplicaveis = [
    ...juntarAoCatalogo(inicio.obrigatorios, catalogo.jornadas).map(
      ({ item, curso }) => ({
        chave: `obrigatorio:${item.cursoId}`,
        titulo: `Obrigatório: ${curso.titulo}`,
        origem: item.origem,
      }),
    ),
    ...juntarAoCatalogo(
      inicio.continuar === null ? [] : [inicio.continuar],
      catalogo.jornadas,
    ).map(({ item, curso }) => ({
      chave: `continuar:${item.aulaId}`,
      titulo: `Continuar: ${curso.titulo}`,
      origem: item.origem,
    })),
    ...juntarAoCatalogo(
      inicio.lembreteReflexao === null ? [] : [inicio.lembreteReflexao],
      catalogo.jornadas,
    ).map(({ item, curso }) => ({
      chave: `lembrete:${item.aulaId}`,
      titulo: `Lembrete de reflexão: ${curso.titulo}`,
      origem: item.origem,
    })),
    ...juntarAoCatalogo(inicio.recomendados, catalogo.jornadas).map(
      ({ item, curso }) => ({
        chave: `recomendado:${item.cursoId}`,
        titulo: `Recomendado: ${curso.titulo}`,
        origem: item.origem,
      }),
    ),
    ...(inicio.proximoEvento === null
      ? []
      : [
          {
            chave: `evento:${inicio.proximoEvento.evento.id}`,
            titulo: `Encontro: ${inicio.proximoEvento.evento.titulo}`,
            origem: inicio.proximoEvento.origem,
          },
        ]),
  ];

  return (
    <div className="flex max-w-3xl flex-col gap-10 pt-4 md:pt-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-titulo-2 md:text-titulo-1">
          Configurações e privacidade<span className="text-coral">.</span>
        </h1>
        <p className="leitura text-muted-foreground">
          A sua empresa nunca lê suas reflexões, conversas com o tutor ou
          respostas do check-in.
        </p>
      </header>

      <div aria-live="polite">
        {aviso === null ? null : (
          <p className="rounded-quadro bg-check-16 px-4 py-3 font-bold">
            {aviso}
          </p>
        )}
        {erro === null ? null : (
          <p
            role="alert"
            className="rounded-quadro bg-amarelo px-4 py-3 font-bold"
          >
            {erro}
          </p>
        )}
      </div>

      <Secao
        id="dados"
        titulo="Seu perfil"
        descricao="Nome e e-mail vêm do cadastro da sua empresa. Se algo estiver errado, peça a correção em Seus direitos."
      >
        <Card asChild className="gap-0 divide-y divide-border py-2">
          <dl>
            {[
              { termo: "Nome", valor: perfil.nome },
              { termo: "E-mail", valor: perfil.email },
              ...(perfilInicial.estado === "respondido"
                ? [
                    { termo: "Cargo", valor: perfilInicial.perfil.cargo },
                    {
                      termo: "Lidera um time",
                      valor: perfilInicial.perfil.lidera ? "Sim" : "Não",
                    },
                  ]
                : []),
            ].map((linha) => (
              <div
                key={linha.termo}
                className="flex flex-col gap-0.5 py-3 sm:flex-row sm:justify-between"
              >
                <dt className="text-sm text-muted-foreground">{linha.termo}</dt>
                <dd className="font-bold break-all">{linha.valor}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Link
          to="/perfil-inicial"
          className={buttonVariants({ variant: "outline", className: "w-fit" })}
        >
          <PencilLine aria-hidden />
          {perfilInicial.estado === "respondido"
            ? "Refazer o perfil inicial"
            : "Responder o perfil inicial"}
        </Link>
      </Secao>

      <Secao
        id="avisos"
        titulo="Avisos"
        descricao="O que podemos te avisar. Desligado, nada daquele tipo chega."
      >
        <Card className="gap-0 divide-y divide-border py-2">
          {(
            [
              "evento",
              "lembrete_reflexao",
              "prioridade",
            ] satisfies (keyof PreferenciasNotificacao)[]
          ).map((chave) => (
            <LinhaInterruptor
              key={chave}
              titulo={rotuloPreferencia[chave].titulo}
              detalhe={rotuloPreferencia[chave].detalhe}
              marcado={preferencias[chave]}
              ocupado={ocupado !== null}
              aoMudar={(valor) => mudarPreferencia(chave, valor)}
            />
          ))}
        </Card>
      </Secao>

      <Secao
        id="consentimentos"
        titulo="O que você autorizou"
        descricao="Dados sensíveis só são guardados com a sua autorização. Desligar para de guardar as respostas novas."
      >
        <Card className="gap-0 py-2">
          {consentimentos.length === 0 ? (
            <p className="py-3">
              Nada autorizado por enquanto. O check-in de bem-estar pede a sua
              autorização quando você responde.
            </p>
          ) : (
            consentimentos.map((consentimento) => (
              <LinhaInterruptor
                key={consentimento.finalidade}
                titulo={nomeDaFinalidade(consentimento.finalidade)}
                detalhe={`${consentimento.decisao === "concedido" ? "Concedido" : "Revogado"} em ${formatarDataLonga(consentimento.registradoEm)}`}
                marcado={consentimento.decisao === "concedido"}
                ocupado={ocupado !== null}
                aoMudar={(valor) => mudarConsentimento(consentimento, valor)}
              />
            ))
          )}
        </Card>
      </Secao>

      <Secao
        id="por-que"
        titulo="Por que isso está no seu Início"
        descricao="Cada item do Início tem um motivo: a sua empresa pediu, o seu perfil sugeriu ou você já tinha começado. Abra um item para ver qual."
      >
        {itensExplicaveis.length === 0 ? (
          <p className="text-muted-foreground">
            Não há itens no seu Início agora.
          </p>
        ) : (
          <Card asChild className="gap-0 divide-y divide-border py-2">
            <ul>
              {itensExplicaveis.map((item) => (
                <li
                  key={item.chave}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="font-bold">{item.titulo}</span>
                  <PorQueEstouVendo
                    forma="botao"
                    cliente={cliente}
                    itemId={item.chave}
                    origem={item.origem}
                    titulo="Por que estou vendo isso?"
                    item={item.titulo}
                    motivo={null}
                  />
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Secao>

      <Secao
        id="direitos"
        titulo="Seus direitos"
        descricao="Pela LGPD, você pode pedir uma cópia, uma correção, uma explicação ou a exclusão dos seus dados. Cada pedido tem prazo, e você acompanha aqui."
      >
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => pedir("copia")}
            disabled={ocupado !== null}
          >
            {ocupado === "pedido:copia" ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <Download aria-hidden />
            )}
            Pedir cópia dos meus dados
          </Button>
          <Button
            variant="outline"
            onClick={() => pedir("correcao")}
            disabled={ocupado !== null}
          >
            <PencilLine aria-hidden />
            Pedir correção
          </Button>
          <Button
            variant="outline"
            onClick={() => pedir("explicacao")}
            disabled={ocupado !== null}
          >
            Pedir explicação do uso
          </Button>
          <Button
            variant="destructive"
            onClick={() => setConfirmarExclusao(true)}
            disabled={ocupado !== null}
          >
            <Trash2 aria-hidden />
            Pedir exclusão dos dados
          </Button>
        </div>
        {listaPedidos.itens.length === 0 ? null : (
          <>
            <h3 className="pt-2 font-black">Seus pedidos</h3>
            <Card asChild className="gap-0 divide-y divide-border py-2">
              <ul>
                {listaPedidos.itens.map((pedido) => (
                  <li
                    key={pedido.id}
                    className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="flex flex-col">
                      <span className="font-bold">
                        {rotuloPedido[pedido.tipo]}
                      </span>
                      <span className="text-sm text-muted-foreground first-letter:uppercase">
                        Aberto {formatarDiaEHora(pedido.criadoEm)}
                      </span>
                    </span>
                    <span className="text-sm font-bold">
                      {pedido.estado === "atendido" &&
                      pedido.atendidoEm !== null
                        ? `Atendido em ${formatarDataLonga(pedido.atendidoEm)}`
                        : `Em aberto · prazo até ${formatarDataLonga(pedido.prazoEm)}`}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
            <CarregarMais {...listaPedidos} />
          </>
        )}
      </Secao>

      <Dialog open={confirmarExclusao} onOpenChange={setConfirmarExclusao}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pedir a exclusão dos seus dados?</DialogTitle>
            <DialogDescription>
              Quando o pedido for atendido, sua conta, progresso, reflexões,
              conversas com o tutor e check-ins são apagados e não voltam.
              Certificados emitidos deixam de valer. Até lá, tudo continua
              funcionando.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmarExclusao(false);
                pedir("exclusao");
              }}
            >
              Pedir exclusão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
