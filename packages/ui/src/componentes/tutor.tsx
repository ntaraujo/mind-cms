import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link } from "@tanstack/react-router";
import { ORPCError } from "@orpc/client";
import { Data, Effect } from "effect";
import {
  ArrowUp,
  BookOpen,
  Ellipsis,
  FileText,
  LifeBuoy,
  LoaderCircle,
  MessageSquarePlus,
  SearchX,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from "lucide-react";

import {
  type AulaId,
  type AvaliacaoTutor,
  type ClienteContrato,
  type ConversaTutor,
  type ConversaTutorId,
  type DesfechoTutor,
  type FonteTutor,
  type MensagemTutor,
  type RespostaTutorId,
  type TrechoRespostaTutor,
  turnosHistoricoTutor,
} from "@mind/contrato";

import { TextoComTarjas, TextoRedigido } from "@/componentes/tarja";
import { Button } from "@/componentes/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/componentes/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/componentes/ui/dropdown-menu";
import { chamar, type CodigoErroBase } from "@/contrato/erros";
import { formatarHora } from "@/lib/formato";
import { useFiltroPrivacidade, type EstadoFiltro } from "@/privacidade/filtro";
import { cn } from "@/lib/utils";

type FalhaTutor = Extract<MensagemTutor, { tipo: "falhou" }>["causa"];
type UsoTutor = Extract<MensagemTutor, { tipo: "uso" }>;

const mensagemDaFalha: Readonly<Record<FalhaTutor, string>> = {
  limite_de_uso:
    "Você usou todas as perguntas deste minuto. Espere um minuto para perguntar de novo.",
  privacidade_indisponivel:
    "O filtro de dados pessoais do servidor não respondeu, então a pergunta não foi enviada ao tutor.",
  conversa_nao_encontrada:
    "Esta conversa não existe mais: ela foi apagada ou passou do prazo de guarda. Comece uma conversa nova.",
  prazo: "O tutor demorou demais para responder e a pergunta foi encerrada.",
  servico_indisponivel: "O tutor está fora do ar agora.",
};

const mensagemErroApagamento: Readonly<Record<CodigoErroBase, string>> = {
  NAO_AUTENTICADO:
    "Sua sessão expirou. Entre novamente para apagar a conversa.",
  SEM_PERMISSAO: "Você está sem permissão para apagar esta conversa.",
  NAO_ENCONTRADO: "Esta conversa não foi encontrada.",
  ENTRADA_INVALIDA: "O pedido de exclusão é inválido.",
  CONFLITO: "Ocorreu um conflito ao apagar a conversa.",
  ENTREGA_INDISPONIVEL:
    "Não conseguimos confirmar a exclusão. Confira a conversa antes de tentar novamente.",
};

/** O filtro de privacidade não cobriu a pergunta; a causa é a original. */
class PerguntaNaoProtegida extends Data.TaggedError("PerguntaNaoProtegida")<{
  readonly cause: unknown;
}> {}

/** A resposta parou antes do fim; a causa é a original. */
class PerguntaInterrompida extends Data.TaggedError("PerguntaInterrompida")<{
  readonly cause: unknown;
}> {}

/** A exclusão da conversa não foi confirmada; a causa é a original. */
class ExclusaoNaoConfirmada extends Data.TaggedError("ExclusaoNaoConfirmada")<{
  readonly cause: unknown;
}> {}

interface Troca {
  readonly chave: string;
  /** A pergunta mascarada: a que foi para o tutor e fica no histórico. */
  readonly pergunta: string;
  /**
   * O que o aluno digitou, só nas perguntas feitas nesta tela e só na
   * memória dela: serve para a animação de riscar. Nunca é enviado.
   */
  readonly original: string | null;
  readonly etapas: readonly string[];
  readonly trechos: readonly TrechoRespostaTutor[];
  /** O parágrafo que ainda está chegando, token a token. */
  readonly rascunho: string;
  readonly desfecho: DesfechoTutor | null;
  readonly respostaId: RespostaTutorId | null;
  readonly avaliacao: AvaliacaoTutor | null;
  readonly falha: string | null;
}

const trocasDaConversa = (conversa: ConversaTutor): Troca[] =>
  conversa.respostas.map((resposta) => ({
    chave: resposta.id,
    pergunta: resposta.pergunta,
    original: null,
    etapas: [],
    trechos: resposta.trechos,
    rascunho: "",
    desfecho: resposta.desfecho,
    respostaId: resposta.id,
    avaliacao: resposta.avaliacao,
    falha: null,
  }));

/** A fonte de aula abre a aula no bloco citado; a de documento mostra o trecho. */
function Fonte({ fonte }: { fonte: FonteTutor }) {
  if (fonte.tipo === "documento") {
    return (
      <details className="rounded-quadro bg-background px-4 py-3 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold">
          <FileText aria-hidden className="size-4 shrink-0" />
          {fonte.titulo} · {fonte.secao}
        </summary>
        <p className="pt-2 leading-relaxed text-muted-foreground">
          {fonte.trecho}
        </p>
      </details>
    );
  }
  const [, bloco] = fonte.href.split("#");
  const conteudo = (
    <>
      <BookOpen aria-hidden className="size-4 shrink-0" />
      Abrir a aula «{fonte.titulo}» no trecho citado
    </>
  );
  const classe =
    "flex min-h-11 items-center gap-2 rounded-quadro bg-background px-4 py-2 text-sm font-bold underline-offset-4 hover:underline";
  return bloco === undefined ? (
    <Link
      to="/aulas/$aulaId"
      params={{ aulaId: fonte.aulaId }}
      className={classe}
    >
      {conteudo}
    </Link>
  ) : (
    <Link
      to="/aulas/$aulaId"
      params={{ aulaId: fonte.aulaId }}
      hash={bloco}
      className={classe}
    >
      {conteudo}
    </Link>
  );
}

function Resposta({
  troca,
  aoAvaliar,
}: {
  troca: Troca;
  aoAvaliar: (respostaId: RespostaTutorId, avaliacao: AvaliacaoTutor) => void;
}) {
  const { desfecho } = troca;
  return (
    <div
      className={cn(
        "flex max-w-[92%] flex-col gap-3 rounded-cartao p-4 md:p-5",
        desfecho === "crise" ? "bg-amarelo" : "bg-card",
      )}
    >
      {desfecho === "sem_base" ? (
        <p className="inline-flex items-center gap-2 text-sm font-bold">
          <SearchX aria-hidden className="size-4" />
          Sem base nas aulas
        </p>
      ) : null}
      {desfecho === "crise" ? (
        <p className="inline-flex items-center gap-2 text-sm font-bold">
          <LifeBuoy aria-hidden className="size-4" />
          Você não está sozinho
        </p>
      ) : null}
      {troca.trechos.map((trecho, indice) => (
        <div key={indice} className="flex flex-col gap-2">
          <p className="leading-relaxed whitespace-pre-line">{trecho.texto}</p>
          {trecho.fontes.map((fonte, posicao) => (
            <Fonte key={posicao} fonte={fonte} />
          ))}
        </div>
      ))}
      {troca.rascunho === "" ? null : (
        <p className="leading-relaxed whitespace-pre-line">{troca.rascunho}</p>
      )}
      {desfecho === "crise" ? (
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <a href="tel:188">Ligar para o CVV 188</a>
          </Button>
          <Button variant="outline" asChild>
            <a href="tel:192">SAMU 192</a>
          </Button>
        </div>
      ) : null}
      {troca.respostaId === null || desfecho === "crise" ? null : (
        <AvaliarResposta
          respostaId={troca.respostaId}
          avaliacao={troca.avaliacao}
          aoAvaliar={aoAvaliar}
        />
      )}
    </div>
  );
}

function AvaliarResposta({
  respostaId,
  avaliacao,
  aoAvaliar,
}: {
  respostaId: RespostaTutorId;
  avaliacao: AvaliacaoTutor | null;
  aoAvaliar: (respostaId: RespostaTutorId, avaliacao: AvaliacaoTutor) => void;
}) {
  return (
    <div className="-mb-2 flex items-center gap-1 text-xs">
      <span className="mr-1 text-muted-foreground">Ajudou?</span>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Ajudou"
        aria-pressed={avaliacao === "positiva"}
        className={cn(avaliacao === "positiva" && "bg-check-16")}
        onClick={() => aoAvaliar(respostaId, "positiva")}
      >
        <ThumbsUp aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Não ajudou"
        aria-pressed={avaliacao === "negativa"}
        className={cn(avaliacao === "negativa" && "bg-coral-16")}
        onClick={() => aoAvaliar(respostaId, "negativa")}
      >
        <ThumbsDown aria-hidden />
      </Button>
    </div>
  );
}

/**
 * O filtro do aparelho fica numa linha pequena dentro da caixa de texto:
 * diz o que acontece com a pergunta e só cresce quando há algo a fazer.
 */
function SituacaoFiltro({
  estado,
  protegendo,
}: {
  estado: EstadoFiltro;
  protegendo: boolean;
}) {
  if (estado.fase === "falhou") return null;
  return (
    <p
      className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"
      title="Nomes, documentos e contatos são cobertos neste aparelho antes de a pergunta sair dele."
    >
      {protegendo ? (
        <LoaderCircle aria-hidden className="size-3.5 shrink-0 animate-spin" />
      ) : (
        <ShieldCheck aria-hidden className="size-3.5 shrink-0" />
      )}
      <span className="truncate">
        {protegendo
          ? "Cobrindo dados pessoais neste aparelho…"
          : "Dados pessoais cobertos antes de enviar"}
      </span>
    </p>
  );
}

/**
 * O uso da janela de perguntas como progresso: discreto no começo, em
 * destaque a partir de 80% e em alerta quando acaba.
 */
function MedidorUso({ uso }: { uso: UsoTutor }) {
  if (uso.medicao.situacao === "indisponivel") {
    return (
      <span className="text-xs text-muted-foreground">
        Medição de uso indisponível.
      </span>
    );
  }
  const fracao = Math.min(1, uso.medicao.usadas / uso.medicao.limite);
  const nivel = fracao >= 1 ? "fim" : fracao >= 0.8 ? "perto" : "folga";
  const descricao = `${uso.medicao.usadas} de ${uso.medicao.limite} perguntas no último minuto. A próxima vaga abre às ${formatarHora(uso.medicao.renovaEm)}.`;
  return (
    <span
      title={descricao}
      className={cn(
        "inline-flex items-center gap-2 text-xs",
        nivel === "folga" ? "text-muted-foreground" : "font-bold",
        nivel === "fim" && "text-destructive",
      )}
    >
      <span className="sr-only">{descricao}</span>
      <span
        aria-hidden
        className="h-1.5 w-12 overflow-hidden rounded-pilula bg-muted"
      >
        <span
          style={{ width: `${fracao * 100}%` }}
          className={cn(
            "block h-full rounded-pilula transition-[width] duration-300 ease-mind",
            nivel === "folga" && "bg-cinza-300",
            nivel === "perto" && "bg-coral",
            nivel === "fim" && "bg-destructive",
          )}
        />
      </span>
      <span aria-hidden>
        {uso.medicao.usadas} de {uso.medicao.limite}
      </span>
    </span>
  );
}

/** As etapas reais do tutor: uma linha viva enquanto responde, recolhidas depois. */
function Etapas({
  troca,
  emAndamento,
}: {
  troca: Troca;
  emAndamento: boolean;
}) {
  if (troca.etapas.length === 0) return null;
  if (emAndamento) {
    return (
      <p
        role="status"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground"
      >
        <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin" />
        {troca.etapas[troca.etapas.length - 1]}
      </p>
    );
  }
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="w-fit cursor-pointer rounded-pilula py-1 font-bold hover:text-foreground">
        Como o tutor chegou aqui
      </summary>
      <ol className="flex flex-col gap-1 pt-1 pl-1">
        {troca.etapas.map((etapa, indice) => (
          <li key={indice} className="flex items-start gap-2">
            <span
              aria-hidden
              className="mt-1.5 size-1 shrink-0 rounded-redondo bg-cinza-300"
            />
            {etapa}
          </li>
        ))}
      </ol>
    </details>
  );
}

/**
 * A conversa com o tutor: pergunta mascarada no aparelho, mensagens de etapa
 * reais enquanto a resposta chega, fontes clicáveis, recusa clara, avaliação
 * e apagar conversa. Com `aulaId`, a aula aberta entra como contexto.
 * `cabecalho` é o título de quem abriga a conversa; o menu da conversa e
 * `acoes` (como fechar o painel) ficam ao lado dele.
 */
export function PainelTutor({
  cliente,
  aulaId,
  conversaInicial,
  cabecalho,
  acoes,
  largura,
}: {
  cliente: ClienteContrato;
  aulaId: AulaId | null;
  conversaInicial: ConversaTutor | null;
  cabecalho: ReactNode;
  acoes: ReactNode;
  /** `pagina` centraliza a conversa numa coluna; `painel` ocupa o painel. */
  largura: "pagina" | "painel";
}) {
  const { estado, proteger, tentarDeNovo } = useFiltroPrivacidade();
  const [conversaId, setConversaId] = useState<ConversaTutorId | null>(
    conversaInicial === null ? null : conversaInicial.id,
  );
  const [trocas, setTrocas] = useState<Troca[]>(
    conversaInicial === null ? [] : trocasDaConversa(conversaInicial),
  );
  const [texto, setTexto] = useState("");
  const [fase, setFase] = useState<"livre" | "protegendo" | "respondendo">(
    "livre",
  );
  const [uso, setUso] = useState<UsoTutor | null>(null);
  const [limiteEsgotado, setLimiteEsgotado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [falhaApagamento, setFalhaApagamento] = useState<Error | null>(null);
  const [apagando, setApagando] = useState(false);
  const [apagamentoEmAndamento, setApagamentoEmAndamento] = useState(false);
  const listaRef = useRef<HTMLDivElement>(null);
  const idCampo = useId();

  // A conversa acompanha a última mensagem enquanto ela chega.
  useEffect(() => {
    const lista = listaRef.current;
    if (lista !== null) lista.scrollTop = lista.scrollHeight;
  }, [trocas]);

  const atualizar = (chave: string, mudar: (troca: Troca) => Troca) =>
    setTrocas((atuais) =>
      atuais.map((troca) => (troca.chave === chave ? mudar(troca) : troca)),
    );

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    const pergunta = texto.trim();
    if (
      pergunta === "" ||
      fase !== "livre" ||
      apagamentoEmAndamento ||
      estado.fase === "falhou"
    )
      return;
    setUso(null);
    setLimiteEsgotado(false);
    setErro(null);
    setFase("protegendo");
    await Effect.runPromise(
      Effect.gen(function* () {
        const protegido = yield* Effect.tryPromise({
          try: async () => (await proteger(pergunta)).texto,
          catch: (causa) => new PerguntaNaoProtegida({ cause: causa }),
        });
        // A conversa vive na memória da tela e vai junto com a pergunta; o
        // servidor mascara de novo antes de qualquer modelo ler.
        const historico = trocas
          .filter(
            (troca) => troca.desfecho !== null && troca.trechos.length > 0,
          )
          .slice(-turnosHistoricoTutor)
          .map((troca) => ({
            pergunta: troca.pergunta,
            resposta: troca.trechos.map(({ texto }) => texto).join("\n\n"),
          }));
        const chave = crypto.randomUUID();
        setTexto("");
        setTrocas((atuais) => [
          ...atuais,
          {
            chave,
            pergunta: protegido,
            original: pergunta,
            etapas: [],
            trechos: [],
            rascunho: "",
            desfecho: null,
            respostaId: null,
            avaliacao: null,
            falha: null,
          },
        ]);
        setFase("respondendo");
        yield* Effect.tryPromise({
          try: async () => {
            const mensagens = await cliente.tutor.perguntar({
              texto: protegido,
              aulaId,
              conversaId,
              historico,
            });
            for await (const mensagem of mensagens) {
              switch (mensagem.tipo) {
                case "etapa":
                  // O uso vem estruturado na mensagem `uso` e vai para o rodapé.
                  if (mensagem.fase === "limite") break;
                  atualizar(chave, (troca) => ({
                    ...troca,
                    etapas: [...troca.etapas, mensagem.mensagem],
                  }));
                  break;
                case "uso":
                  setUso(mensagem);
                  break;
                case "fragmento":
                  atualizar(chave, (troca) => ({
                    ...troca,
                    rascunho:
                      troca.rascunho.slice(0, mensagem.desde) + mensagem.texto,
                  }));
                  break;
                case "trecho":
                  atualizar(chave, (troca) => ({
                    ...troca,
                    trechos: [...troca.trechos, mensagem.trecho],
                    rascunho: "",
                  }));
                  break;
                case "notificacao_falhou":
                  atualizar(chave, (troca) => ({
                    ...troca,
                    etapas: [
                      ...troca.etapas,
                      "A resposta foi dada, mas o registro do aviso falhou.",
                    ],
                  }));
                  break;
                case "concluida":
                  setConversaId(mensagem.conversaId);
                  setLimiteEsgotado(false);
                  atualizar(chave, (troca) => ({
                    ...troca,
                    desfecho: mensagem.desfecho,
                    respostaId: mensagem.respostaId,
                  }));
                  break;
                case "falhou":
                  // Sem perguntas neste minuto, a pergunta volta para a caixa e o
                  // aviso fica junto dela, em vez de uma troca que não aconteceu.
                  if (mensagem.causa === "limite_de_uso") {
                    setTrocas((atuais) =>
                      atuais.filter((troca) => troca.chave !== chave),
                    );
                    setTexto(pergunta);
                    setLimiteEsgotado(true);
                    break;
                  }
                  if (mensagem.causa === "conversa_nao_encontrada") {
                    setConversaId(null);
                  }
                  atualizar(chave, (troca) => ({
                    ...troca,
                    rascunho: "",
                    falha: mensagemDaFalha[mensagem.causa],
                  }));
                  break;
              }
            }
          },
          catch: (causa) => new PerguntaInterrompida({ cause: causa }),
        }).pipe(
          Effect.catch((falha) =>
            Effect.sync(() => {
              atualizar(chave, (troca) => ({
                ...troca,
                rascunho: "",
                falha: `A pergunta não chegou ao fim: ${falha.cause instanceof Error ? falha.cause.message : String(falha.cause)}`,
              }));
            }),
          ),
          Effect.ensuring(Effect.sync(() => setFase("livre"))),
        );
      }).pipe(
        Effect.catchTag("PerguntaNaoProtegida", (falha) =>
          Effect.sync(() => {
            setFase("livre");
            console.error(
              "Filtro de dados pessoais na pergunta ao tutor",
              falha.cause,
            );
            setErro(
              "Não conseguimos cobrir os dados pessoais da pergunta, então nada foi enviado. Tente de novo.",
            );
          }),
        ),
      ),
    );
  };

  const avaliar = async (
    respostaId: RespostaTutorId,
    avaliacao: AvaliacaoTutor,
  ) => {
    const resultado = await chamar(
      cliente.tutor.avaliarResposta({ respostaId, avaliacao }),
    );
    if (!resultado.ok) {
      setErro(`Não conseguimos guardar a avaliação: ${resultado.mensagem}`);
      return;
    }
    setTrocas((atuais) =>
      atuais.map((troca) =>
        troca.respostaId === respostaId ? { ...troca, avaliacao } : troca,
      ),
    );
  };

  const apagar = async () => {
    if (conversaId === null || apagamentoEmAndamento) return;
    setApagamentoEmAndamento(true);
    setErro(null);
    setFalhaApagamento(null);
    await Effect.runPromise(
      Effect.tryPromise({
        try: async () => {
          const resultado = await cliente.tutor.apagarConversa({ conversaId });
          setApagando(false);
          if (resultado.agenda === "falhou") {
            setErro(
              "A conversa foi apagada, mas o cancelamento da retenção falhou.",
            );
          }
          setConversaId(null);
          setTrocas([]);
        },
        catch: (causa) => new ExclusaoNaoConfirmada({ cause: causa }),
      }).pipe(
        Effect.catch(({ cause: causa }) =>
          Effect.sync(() => {
            setApagando(false);
            if (causa instanceof ORPCError && causa.defined) {
              const codigo: string = causa.code;
              switch (codigo) {
                case "NAO_AUTENTICADO":
                case "SEM_PERMISSAO":
                case "NAO_ENCONTRADO":
                case "ENTRADA_INVALIDA":
                case "CONFLITO":
                  setFalhaApagamento(
                    new Error(mensagemErroApagamento[codigo], { cause: causa }),
                  );
                  return;
              }
            }
            setFalhaApagamento(
              new Error("Não foi possível confirmar a exclusão da conversa.", {
                cause: causa,
              }),
            );
          }),
        ),
        Effect.ensuring(Effect.sync(() => setApagamentoEmAndamento(false))),
      ),
    );
  };

  const ocupado = fase !== "livre" || apagamentoEmAndamento;
  const podeEnviar = estado.fase !== "falhou" && !ocupado;
  const coluna = largura === "pagina" ? "mx-auto w-full max-w-3xl" : "w-full";
  const ultima = trocas.at(-1);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className={cn("flex items-start justify-between gap-2 pb-3", coluna)}
      >
        <div className="min-w-0">{cabecalho}</div>
        <div className="flex shrink-0 items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Opções da conversa"
                title="Opções da conversa"
              >
                <Ellipsis aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                disabled={ocupado || trocas.length === 0}
                onSelect={() => {
                  setConversaId(null);
                  setTrocas([]);
                  setErro(null);
                }}
              >
                <MessageSquarePlus aria-hidden />
                Nova conversa
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={ocupado || conversaId === null}
                onSelect={() => setApagando(true)}
                className="text-destructive"
              >
                <Trash2 aria-hidden />
                Apagar conversa
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {acoes}
        </div>
      </div>

      <div
        ref={listaRef}
        className="-mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1"
        aria-live="polite"
      >
        <div className={cn("flex flex-1 flex-col gap-6 py-2", coluna)}>
          {trocas.length === 0 ? (
            <div className="m-auto flex max-w-sm flex-col items-center gap-2 py-8 text-center">
              <span className="grid size-12 place-items-center rounded-redondo bg-card">
                <BookOpen aria-hidden className="size-5" />
              </span>
              <p className="font-bold">
                {aulaId === null
                  ? "Pergunte sobre as aulas do seu pacote."
                  : "Pergunte sobre esta aula ou sobre as outras do seu pacote."}
              </p>
              <p className="text-sm text-muted-foreground">
                O tutor responde só com o que está nas aulas e nos documentos de
                apoio, e mostra de onde tirou cada parte. Quando não encontra,
                ele diz.
              </p>
            </div>
          ) : null}
          {trocas.map((troca) => {
            const emAndamento =
              fase === "respondendo" &&
              troca === ultima &&
              troca.desfecho === null &&
              troca.falha === null;
            return (
              <article key={troca.chave} className="flex flex-col gap-2">
                <div className="ml-auto max-w-[85%] rounded-cartao rounded-br-quadro bg-primary px-4 py-3 text-primary-foreground superficie-escura">
                  <h3 className="sr-only">Sua pergunta</h3>
                  {troca.original === null ? (
                    <TextoComTarjas
                      texto={troca.pergunta}
                      className="leading-relaxed whitespace-pre-wrap"
                    />
                  ) : (
                    <TextoRedigido
                      original={troca.original}
                      mascarado={troca.pergunta}
                      className="whitespace-pre-wrap"
                    />
                  )}
                </div>
                <Etapas troca={troca} emAndamento={emAndamento} />
                {troca.falha === null ? null : (
                  <p
                    role="alert"
                    className="max-w-[92%] rounded-cartao bg-amarelo px-4 py-3 text-sm font-bold"
                  >
                    {troca.falha}
                  </p>
                )}
                {troca.trechos.length === 0 && troca.rascunho === "" ? null : (
                  <Resposta
                    troca={troca}
                    aoAvaliar={(id, valor) => void avaliar(id, valor)}
                  />
                )}
              </article>
            );
          })}
        </div>
      </div>

      <div className={cn("flex flex-col gap-2 pt-3", coluna)}>
        {limiteEsgotado ? (
          <p
            role="alert"
            className="rounded-quadro bg-amarelo px-4 py-3 text-sm"
          >
            <span className="font-bold">
              Você usou as perguntas deste minuto.
            </span>{" "}
            {uso === null
              ? "Elas voltam a liberar em até um minuto."
              : uso.medicao.situacao === "indisponivel"
                ? "A medição de uso está indisponível."
                : `A próxima libera às ${formatarHora(uso.medicao.renovaEm)}.`}{" "}
            Sua pergunta ficou na caixa.
          </p>
        ) : null}
        {estado.fase === "falhou" ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-quadro bg-amarelo px-4 py-3 text-sm"
          >
            <p className="font-bold">
              Não conseguimos preparar o filtro de privacidade.
            </p>
            <Button variant="outline" size="sm" onClick={tentarDeNovo}>
              Tentar de novo
            </Button>
          </div>
        ) : null}
        {erro === null ? null : (
          <p role="alert" className="text-sm font-bold text-destructive">
            {erro}
          </p>
        )}
        {falhaApagamento === null ? null : (
          <p role="alert" className="text-sm font-bold text-destructive">
            {falhaApagamento.message}
          </p>
        )}
        <form
          onSubmit={(evento) => void enviar(evento)}
          className="flex flex-col gap-1 rounded-cartao border border-input bg-card px-4 pt-3 pb-2 transition-colors focus-within:border-foreground"
        >
          <label htmlFor={idCampo} className="sr-only">
            Sua pergunta ao tutor
          </label>
          <textarea
            id={idCampo}
            value={texto}
            maxLength={4000}
            rows={1}
            onChange={(evento) => setTexto(evento.target.value)}
            onKeyDown={(evento) => {
              if (
                evento.key === "Enter" &&
                !evento.shiftKey &&
                !evento.nativeEvent.isComposing
              ) {
                evento.preventDefault();
                evento.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Pergunte ao tutor"
            className="field-sizing-content max-h-48 min-h-11 w-full resize-none bg-transparent py-1 text-base outline-none placeholder:text-muted-foreground"
          />
          <div className="flex items-center justify-between gap-3">
            <SituacaoFiltro
              estado={estado}
              protegendo={fase === "protegendo"}
            />
            <div className="flex shrink-0 items-center gap-2">
              {uso === null ? null : <MedidorUso uso={uso} />}
              <Button
                type="submit"
                size="icon"
                disabled={!podeEnviar || texto.trim() === ""}
                aria-label={
                  fase === "respondendo"
                    ? "O tutor está respondendo"
                    : "Enviar pergunta"
                }
                title="Enviar (Enter). Shift+Enter quebra a linha."
                className="size-9 rounded-redondo"
              >
                {ocupado ? (
                  <LoaderCircle aria-hidden className="animate-spin" />
                ) : (
                  <ArrowUp aria-hidden />
                )}
              </Button>
            </div>
          </div>
        </form>
      </div>

      <Dialog open={apagando} onOpenChange={setApagando}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apagar esta conversa?</DialogTitle>
            <DialogDescription>
              As perguntas e respostas somem do seu histórico e não voltam. As
              aulas e o seu progresso não mudam.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Manter</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={apagamentoEmAndamento}
              onClick={() => void apagar()}
            >
              Apagar conversa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
