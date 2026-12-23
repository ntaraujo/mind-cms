import { useRef, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { safe } from "@orpc/client";
import jsQR from "jsqr";
import {
  ArrowLeftRight,
  Camera,
  ChevronRight,
  CircleAlert,
  History,
  LoaderCircle,
  TicketCheck,
  TicketX,
  UserCheck,
} from "lucide-react";

import {
  codigoQrSchema,
  type CodigoQr,
  type Empresa,
  type EventoAoVivoId,
  type EventoAoVivoResumo,
} from "@mind/contrato";

import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import { EstadoVazio } from "@/componentes/estados";
import { AvisoFalha, FalhaDaTela } from "@/componentes/plataforma/estados";
import {
  BlocoData,
  EscolhaEmpresa,
  EsqueletoEventosPlataforma,
  SeloModalidade,
  intervaloDeHoras,
  lerBuscaEmpresa,
} from "@/componentes/plataforma/eventos";
import { Button } from "@/componentes/ui/button";
import { executar, motivoDaFalha, type Resultado } from "@/lib/chamada";
import { sessaoDaPlataforma } from "@/lib/sessao-plataforma";
import { fimDoEvento } from "@/lib/eventos";
import { formatarDiaEHora, formatarHora } from "@/lib/formato";
import { comPrazo } from "@/lib/prazo";
import { cn } from "@/lib/utils";

/** Empresa e evento ficam no endereço, para a porta abrir direto no evento. */
export interface BuscaCredenciamento {
  empresa?: string;
  evento?: string;
}

type Alvo =
  | { readonly tipo: "sem_empresa" }
  | { readonly tipo: "nao_encontrada" }
  | {
      readonly tipo: "empresa";
      readonly empresa: Empresa;
      readonly agenda: readonly EventoAoVivoResumo[];
    };

export interface Leitura {
  readonly empresas: readonly Empresa[];
  readonly alvo: Alvo;
}

export const Route = createFileRoute("/plataforma/credenciamento")({
  validateSearch: (search: Record<string, unknown>): BuscaCredenciamento => {
    // O evento fica como veio: sem par na agenda, a tela diz que ele não
    // está lá, em vez de ignorá-lo.
    const evento = search["evento"];
    return {
      ...lerBuscaEmpresa(search),
      ...(evento === undefined ? {} : { evento: String(evento) }),
    };
  },
  loaderDeps: ({ search }) => ({
    empresa: search.empresa === undefined ? null : search.empresa,
  }),
  loader: async ({
    context: { cliente, acesso },
    deps,
  }): Promise<Resultado<Leitura>> => {
    // A guarda da área já conferiu a sessão nesta navegação.
    const sessao = sessaoDaPlataforma(acesso);
    const [empresas] = await Promise.all([
      executar((signal) => cliente.empresas.listar(undefined, { signal })),
    ]);
    if (!sessao.ok) return sessao;
    if (!empresas.ok) return empresas;
    // Sem empresa no endereço, a porta abre na empresa em que a conta atua.
    const pedida =
      deps.empresa === null ? sessao.valor.empresaId : deps.empresa;
    const empresa = empresas.valor.find((item) => item.id === pedida);
    if (empresa === undefined)
      return {
        ok: true,
        valor: {
          empresas: empresas.valor,
          alvo:
            deps.empresa === null
              ? { tipo: "sem_empresa" }
              : { tipo: "nao_encontrada" },
        },
      };
    // A agenda do servidor traz só os eventos que ainda não terminaram.
    const agenda = await executar((signal) =>
      cliente.eventosAoVivo.agenda({ empresaId: empresa.id }, { signal }),
    );
    if (!agenda.ok) return agenda;
    return {
      ok: true,
      valor: {
        empresas: empresas.valor,
        alvo: { tipo: "empresa", empresa, agenda: agenda.valor },
      },
    };
  },
  head: () => ({ meta: [{ title: "Credenciamento · Plataforma" }] }),
  pendingComponent: EsqueletoEventosPlataforma,
  component: TelaCredenciamento,
});

function TelaCredenciamento() {
  const leitura = Route.useLoaderData();
  if (!leitura.ok)
    return <FalhaDaTela titulo="o credenciamento" falha={leitura} />;
  return <Credenciamento {...leitura.valor} />;
}

/** O que o servidor e a foto disseram de um ingresso. */
type Resposta =
  | {
      readonly tipo: "liberado";
      readonly codigoQr: CodigoQr;
      readonly credenciadoEm: string;
    }
  | {
      readonly tipo: "ja_entrou";
      readonly codigoQr: CodigoQr;
      readonly credenciadoEm: string;
    }
  | { readonly tipo: "outro_evento"; readonly codigoQr: CodigoQr }
  | {
      readonly tipo: "falha";
      readonly titulo: string;
      readonly motivo: string;
    };

/** O que a porta viu em cada leitura, da mais recente para a mais antiga. */
type LeituraIngresso = Resposta & {
  readonly numero: number;
  readonly eventoId: EventoAoVivoId;
  readonly eventoTitulo: string;
};

/**
 * O contrato devolve o mesmo ingresso na primeira entrada e nas seguintes.
 * Sem relógio do aparelho, a tela só afirma "já entrou" quando sabe: o mesmo
 * QR já passou nesta tela, ou o horário que o servidor registrou é anterior
 * a uma entrada nova que o próprio servidor registrou antes nesta tela.
 */
const classificar = (
  codigoQr: CodigoQr,
  credenciadoEm: string,
  eventoId: EventoAoVivoId,
  anteriores: readonly LeituraIngresso[],
): "liberado" | "ja_entrou" => {
  const doEvento = anteriores.filter((item) => item.eventoId === eventoId);
  const mesmoQr = doEvento.some(
    (item) =>
      (item.tipo === "liberado" || item.tipo === "ja_entrou") &&
      item.codigoQr === codigoQr,
  );
  if (mesmoQr) return "ja_entrou";
  const anteriorANovaEntrada = doEvento.some(
    (item) =>
      item.tipo === "liberado" &&
      Date.parse(credenciadoEm) < Date.parse(item.credenciadoEm),
  );
  return anteriorANovaEntrada ? "ja_entrou" : "liberado";
};

type FotoLida =
  | { readonly ok: true; readonly codigo: CodigoQr }
  | { readonly ok: false; readonly motivo: string };

/** Lê o QR do ingresso na foto, no próprio aparelho. */
const lerQrDaFoto = async (arquivo: File): Promise<FotoLida> => {
  const [erro, bitmap] = await safe(
    comPrazo(30_000, "A foto demorou mais de 30 segundos para abrir.", () =>
      createImageBitmap(arquivo),
    ),
  );
  if (erro !== null)
    return {
      ok: false,
      motivo:
        "Não conseguimos abrir a foto. Tire outra, com o QR inteiro e boa luz.",
    };
  const escala = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const largura = Math.max(1, Math.round(bitmap.width * escala));
  const altura = Math.max(1, Math.round(bitmap.height * escala));
  const tela = new OffscreenCanvas(largura, altura);
  const contexto = tela.getContext("2d");
  if (contexto === null) {
    bitmap.close();
    return { ok: false, motivo: "Este aparelho não conseguiu ler a foto." };
  }
  contexto.drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();
  const pixels = contexto.getImageData(0, 0, largura, altura);
  const qr = jsQR(pixels.data, largura, altura);
  if (qr === null)
    return {
      ok: false,
      motivo:
        "Não achamos um QR na foto. Enquadre só o QR do ingresso, sem reflexo.",
    };
  const codigo = codigoQrSchema.safeParse(qr.data);
  if (!codigo.success)
    return {
      ok: false,
      motivo: "O QR lido não é de um ingresso desta plataforma.",
    };
  return { ok: true, codigo: codigo.data };
};

function Credenciamento({ empresas, alvo }: Leitura) {
  const busca = Route.useSearch();
  const navegar = useNavigate({ from: Route.fullPath });
  const [leituras, setLeituras] = useState<readonly LeituraIngresso[]>([]);
  // Número de ordem de cada leitura nesta tela, só para a lista.
  const lidas = useRef(0);
  const empresaAtual = alvo.tipo === "empresa" ? alvo.empresa : null;
  const evento =
    alvo.tipo === "empresa" && busca.evento !== undefined
      ? alvo.agenda.find((item) => item.id === busca.evento)
      : undefined;

  if (alvo.tipo === "empresa" && evento !== undefined)
    return (
      <Porta
        empresa={alvo.empresa}
        evento={evento}
        leituras={leituras}
        aoLer={(resposta) => {
          lidas.current += 1;
          const leitura: LeituraIngresso = {
            ...resposta,
            numero: lidas.current,
            eventoId: evento.id,
            eventoTitulo: evento.titulo,
          };
          setLeituras((atuais) => [leitura, ...atuais].slice(0, 50));
        }}
      />
    );

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <CabecalhoPainel
        titulo="Credenciamento"
        descricao="Na porta do evento: escolha o evento e fotografe o QR do ingresso de cada pessoa."
      />

      <section className="flex flex-col gap-3 rounded-cartao bg-card p-5">
        <h2 className="text-sm font-bold">1. Empresa</h2>
        {empresas.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma empresa cadastrada. Para credenciar participantes, cadastre
            a empresa e crie o evento.
          </p>
        ) : (
          <EscolhaEmpresa
            empresas={empresas}
            atual={empresaAtual === null ? null : empresaAtual.id}
            aoEscolher={(empresa) => void navegar({ search: { empresa } })}
          />
        )}
      </section>

      {empresas.length === 0 ? null : alvo.tipo === "sem_empresa" ? (
        <EstadoVazio titulo="Escolha a empresa do evento" nivel="h2">
          O credenciamento vale para os ingressos de uma empresa por vez.
        </EstadoVazio>
      ) : alvo.tipo === "nao_encontrada" ? (
        <EstadoVazio titulo="Esta empresa não está mais cadastrada" nivel="h2">
          Escolha outra empresa acima.
        </EstadoVazio>
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-bold">2. Evento</h2>
          {busca.evento === undefined ? null : (
            <AvisoFalha>
              O evento do endereço não está na agenda de {alvo.empresa.nome}:
              ele já terminou ou é de outra empresa. Escolha um abaixo.
            </AvisoFalha>
          )}
          {alvo.agenda.length === 0 ? (
            <EstadoVazio
              titulo={`Nenhum evento em aberto para ${alvo.empresa.nome}`}
              acao={
                <Button variant="outline" asChild>
                  <Link
                    to="/plataforma/eventos"
                    search={{ empresa: alvo.empresa.id }}
                  >
                    Ver a agenda
                  </Link>
                </Button>
              }
            >
              O credenciamento mostra os eventos que ainda não terminaram.
            </EstadoVazio>
          ) : (
            <ul className="flex flex-col gap-2">
              {alvo.agenda.map((item) => (
                <li key={item.id}>
                  <Link
                    to="/plataforma/credenciamento"
                    search={{ empresa: alvo.empresa.id, evento: item.id }}
                    className="group flex items-center gap-4 rounded-cartao bg-card p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <BlocoData iso={item.inicio} pilar={null} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="leading-tight font-black">
                        {item.titulo}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {intervaloDeHoras(
                          item.inicio,
                          fimDoEvento(item).toISOString(),
                        )}{" "}
                        · {item.local}
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="size-5 shrink-0 opacity-60 transition-transform group-hover:translate-x-1"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {leituras.length === 0 ? null : <Historico leituras={leituras} />}
    </div>
  );
}

function Porta({
  empresa,
  evento,
  leituras,
  aoLer,
}: {
  empresa: Empresa;
  evento: EventoAoVivoResumo;
  leituras: readonly LeituraIngresso[];
  aoLer: (resposta: Resposta) => void;
}) {
  const { cliente } = Route.useRouteContext();
  const [lendo, setLendo] = useState<"foto" | "servidor" | null>(null);
  const ocupado = useRef(false);
  const doEvento = leituras.filter((item) => item.eventoId === evento.id);
  const ultima = doEvento[0];

  async function credenciar(arquivo: File) {
    if (ocupado.current) return;
    ocupado.current = true;
    setLendo("foto");
    aoLer(await responder(arquivo));
    ocupado.current = false;
    setLendo(null);
  }

  async function responder(arquivo: File): Promise<Resposta> {
    const foto = await lerQrDaFoto(arquivo);
    if (!foto.ok)
      return {
        tipo: "falha",
        titulo: "Não deu para ler o QR",
        motivo: foto.motivo,
      };
    setLendo("servidor");
    const resultado = await executar((signal) =>
      cliente.eventosAoVivo.credenciar(
        { empresaId: empresa.id, eventoId: evento.id, codigoQr: foto.codigo },
        { signal },
      ),
    );
    if (!resultado.ok) {
      if (resultado.codigo === "NAO_ENCONTRADO")
        return { tipo: "outro_evento", codigoQr: foto.codigo };
      if (resultado.codigo === "SEM_RESPOSTA")
        return {
          tipo: "falha",
          titulo: "O servidor não respondeu",
          motivo:
            "A entrada pode ter sido registrada. Leia o mesmo ingresso de novo: se já foi, o horário aparece.",
        };
      return {
        tipo: "falha",
        titulo: "Não conseguimos credenciar",
        motivo: motivoDaFalha("credenciar o ingresso", resultado),
      };
    }
    const { credenciadoEm, codigoQr } = resultado.valor;
    if (credenciadoEm === null)
      return {
        tipo: "falha",
        titulo: "A entrada não foi registrada",
        motivo:
          "O servidor respondeu sem horário de entrada. Leia o ingresso de novo.",
      };
    return {
      tipo: classificar(codigoQr, credenciadoEm, evento.id, leituras),
      codigoQr,
      credenciadoEm,
    };
  }

  const liberados = doEvento.filter((item) => item.tipo === "liberado").length;
  const repetidos = doEvento.filter((item) => item.tipo === "ja_entrou").length;
  const recusados = doEvento.filter(
    (item) => item.tipo === "outro_evento" || item.tipo === "falha",
  ).length;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <section className="flex items-start gap-3 rounded-cartao bg-card p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-xs font-bold tracking-[.04em] text-muted-foreground uppercase">
            Credenciando · {empresa.nome}
          </p>
          <h1 className="text-lg leading-tight font-black tracking-[-0.02em]">
            {evento.titulo}
          </h1>
          <p className="text-sm text-muted-foreground first-letter:uppercase">
            {formatarDiaEHora(evento.inicio)} · {evento.local}
          </p>
          <div>
            <SeloModalidade modalidade={evento.modalidade} />
          </div>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link
            to="/plataforma/credenciamento"
            search={{ empresa: empresa.id }}
            aria-label="Trocar de evento"
          >
            <ArrowLeftRight aria-hidden />
            Trocar
          </Link>
        </Button>
      </section>

      <label
        className={cn(
          "flex min-h-24 cursor-pointer items-center justify-center gap-3 rounded-cartao bg-dark px-6 text-lg font-black text-light transition-colors hover:bg-cinza-300 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-dark",
          lendo !== null && "cursor-progress bg-cinza-300",
        )}
      >
        {lendo === null ? (
          <Camera aria-hidden className="size-7" />
        ) : (
          <LoaderCircle aria-hidden className="size-7 animate-spin" />
        )}
        {lendo === "foto"
          ? "Lendo o QR da foto"
          : lendo === "servidor"
            ? "Registrando a entrada"
            : ultima === undefined
              ? "Fotografar o ingresso"
              : "Fotografar o próximo"}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={lendo !== null}
          onChange={(campo) => {
            const arquivos = campo.currentTarget.files;
            const arquivo = arquivos === null ? null : arquivos.item(0);
            campo.currentTarget.value = "";
            if (arquivo !== null) void credenciar(arquivo);
          }}
        />
      </label>

      <div aria-live="assertive" aria-atomic="true">
        {ultima === undefined ? (
          <p className="rounded-cartao bg-card p-5 text-center text-sm text-muted-foreground">
            Peça o ingresso no app, aponte a câmera para o QR e tire a foto. O
            resultado aparece aqui, grande.
          </p>
        ) : (
          <ResultadoGrande leitura={ultima} empresa={empresa} />
        )}
      </div>

      {doEvento.length === 0 ? null : (
        <section
          aria-label="Contagem desta tela"
          className="grid grid-cols-3 gap-2"
        >
          <Contagem valor={liberados} rotulo="liberados" />
          <Contagem valor={repetidos} rotulo="já tinham entrado" />
          <Contagem valor={recusados} rotulo="recusados" />
        </section>
      )}

      {leituras.length === 0 ? null : <Historico leituras={leituras} />}
    </div>
  );
}

function Contagem({ valor, rotulo }: { valor: number; rotulo: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-quadro bg-card px-3 py-3 text-center">
      <span className="text-titulo-2 font-black">{valor}</span>
      <span className="text-xs font-bold text-muted-foreground">{rotulo}</span>
    </div>
  );
}

const finalDoCodigo = (codigo: CodigoQr) => codigo.slice(-6).toUpperCase();

function ResultadoGrande({
  leitura,
  empresa,
}: {
  leitura: LeituraIngresso;
  empresa: Empresa;
}) {
  const visual = {
    liberado: { fundo: "bg-verde", Icone: TicketCheck },
    ja_entrou: { fundo: "bg-amarelo", Icone: UserCheck },
    outro_evento: { fundo: "bg-coral-16", Icone: TicketX },
    falha: { fundo: "bg-muted", Icone: CircleAlert },
  }[leitura.tipo];
  const { Icone } = visual;
  const titulo =
    leitura.tipo === "liberado"
      ? "Entrada liberada"
      : leitura.tipo === "ja_entrou"
        ? "Este ingresso já entrou"
        : leitura.tipo === "outro_evento"
          ? "Ingresso não é deste evento"
          : leitura.titulo;
  return (
    <section
      className={cn(
        "flex flex-col items-center gap-3 rounded-cartao px-6 py-8 text-center text-dark",
        visual.fundo,
      )}
    >
      <span className="grid size-20 place-items-center rounded-redondo bg-light">
        <Icone aria-hidden className="size-10" />
      </span>
      <h2 className="text-titulo-2">{titulo}</h2>
      {leitura.tipo === "liberado" ? (
        <p className="text-lg font-bold">
          Entrada registrada às {formatarHora(leitura.credenciadoEm)}
        </p>
      ) : leitura.tipo === "ja_entrou" ? (
        <p className="text-lg font-bold">
          Credenciado às {formatarHora(leitura.credenciadoEm)}. Confira se é a
          mesma pessoa.
        </p>
      ) : leitura.tipo === "outro_evento" ? (
        <p className="text-base font-bold">
          Nenhuma inscrição de {empresa.nome} neste evento tem este QR. Pode ser
          o ingresso de outro evento ou de outra empresa.
        </p>
      ) : (
        <p className="text-base font-bold">{leitura.motivo}</p>
      )}
      {leitura.tipo === "falha" ? null : (
        <p className="text-sm">
          Ingresso final {finalDoCodigo(leitura.codigoQr)}
        </p>
      )}
    </section>
  );
}

const rotuloDoTipo: Readonly<Record<LeituraIngresso["tipo"], string>> = {
  liberado: "Liberado",
  ja_entrou: "Já tinha entrado",
  outro_evento: "De outro evento",
  falha: "Não lido",
};

function Historico({ leituras }: { leituras: readonly LeituraIngresso[] }) {
  return (
    <section aria-labelledby="lidos" className="flex flex-col gap-3">
      <h2
        id="lidos"
        className="flex items-center gap-2 text-sm font-bold text-muted-foreground"
      >
        <History aria-hidden className="size-4" />
        Lidos nesta tela
      </h2>
      <ol className="flex flex-col gap-2">
        {leituras.map((leitura) => (
          <li
            key={leitura.numero}
            className="flex items-center gap-3 rounded-quadro bg-card px-4 py-3"
          >
            <span
              aria-hidden
              className={cn(
                "size-3 shrink-0 rounded-redondo",
                leitura.tipo === "liberado" && "bg-check",
                leitura.tipo === "ja_entrou" &&
                  "bg-amarelo ring-1 ring-cinza-200",
                leitura.tipo === "outro_evento" && "bg-coral",
                leitura.tipo === "falha" && "bg-cinza-200",
              )}
            />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-bold">
                {rotuloDoTipo[leitura.tipo]}
                {leitura.tipo === "liberado" || leitura.tipo === "ja_entrou"
                  ? ` · ${formatarHora(leitura.credenciadoEm)}`
                  : ""}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {leitura.tipo === "falha"
                  ? leitura.titulo
                  : `Ingresso final ${finalDoCodigo(leitura.codigoQr)}`}{" "}
                · {leitura.eventoTitulo}
              </span>
            </span>
            <span className="text-xs font-bold text-muted-foreground">
              #{leitura.numero}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
