import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ORPCError } from "@orpc/client";
import {
  BookOpen,
  FileText,
  LifeBuoy,
  LoaderCircle,
  SearchX,
  Send,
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
} from "@mind/contrato";

import { TextoComTarjas } from "@/componentes/tarja";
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
import { Textarea } from "@/componentes/ui/textarea";
import { chamar, type CodigoErroBase } from "@/contrato/erros";
import { useFiltroPrivacidade, type EstadoFiltro } from "@/privacidade/filtro";
import { cn } from "@/lib/utils";

type FalhaTutor = Extract<MensagemTutor, { tipo: "falhou" }>["causa"];

const mensagemDaFalha: Readonly<Record<FalhaTutor, string>> = {
  limite_de_uso:
    "Você usou todas as perguntas desta hora. O limite volta a liberar perguntas ao longo da próxima hora.",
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
};

interface Troca {
  readonly chave: string;
  readonly pergunta: string;
  readonly etapas: readonly string[];
  readonly trechos: readonly TrechoRespostaTutor[];
  readonly desfecho: DesfechoTutor | null;
  readonly respostaId: RespostaTutorId | null;
  readonly avaliacao: AvaliacaoTutor | null;
  readonly falha: string | null;
}

const trocasDaConversa = (conversa: ConversaTutor): Troca[] =>
  conversa.respostas.map((resposta) => ({
    chave: resposta.id,
    pergunta: resposta.pergunta,
    etapas: [],
    trechos: resposta.trechos,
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
        "flex flex-col gap-3 rounded-cartao p-5",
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
          <p className="leading-relaxed">{trecho.texto}</p>
          {trecho.fontes.map((fonte, posicao) => (
            <Fonte key={posicao} fonte={fonte} />
          ))}
        </div>
      ))}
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
    <div className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Esta resposta ajudou?</span>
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

const megabytes = (bytes: number) =>
  `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(bytes / 1_000_000)} MB`;

/** O filtro do aparelho é parte do visual: o aluno vê se ele está de pé. */
function SituacaoFiltro({
  estado,
  tentarDeNovo,
}: {
  estado: EstadoFiltro;
  tentarDeNovo: () => void;
}) {
  switch (estado.fase) {
    case "parado":
    case "carregando":
      return (
        <p
          role="status"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground"
        >
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          {estado.fase === "carregando" && estado.total > 0
            ? `Preparando o filtro de dados pessoais neste aparelho: ${megabytes(estado.carregado)} de ${megabytes(estado.total)}.`
            : "Preparando o filtro de dados pessoais neste aparelho."}
        </p>
      );
    case "pronto":
      return (
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldCheck aria-hidden className="size-4" />
          Nomes, documentos e contatos são cobertos neste aparelho antes de
          enviar.
        </p>
      );
    case "falhou":
      return (
        <div role="alert" className="flex flex-col gap-2 text-sm">
          <p className="font-bold">
            O filtro de dados pessoais não carregou neste aparelho, então o
            tutor não recebe perguntas por enquanto.
          </p>
          <p className="text-muted-foreground">Motivo: {estado.motivo}</p>
          <div>
            <Button variant="outline" size="sm" onClick={tentarDeNovo}>
              Tentar carregar de novo
            </Button>
          </div>
        </div>
      );
  }
}

/**
 * A conversa com o tutor: pergunta mascarada no aparelho, mensagens de etapa
 * reais enquanto a resposta chega, fontes clicáveis, recusa clara, avaliação
 * e apagar conversa. Com `aulaId`, a aula aberta entra como contexto.
 */
export function PainelTutor({
  cliente,
  aulaId,
  conversaInicial,
}: {
  cliente: ClienteContrato;
  aulaId: AulaId | null;
  conversaInicial: ConversaTutor | null;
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
  const [uso, setUso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [falhaApagamento, setFalhaApagamento] = useState<Error | null>(null);
  const [apagando, setApagando] = useState(false);
  const [apagamentoEmAndamento, setApagamentoEmAndamento] = useState(false);
  const fimRef = useRef<HTMLDivElement>(null);
  const idCampo = useId();

  useEffect(() => {
    fimRef.current?.scrollIntoView({ block: "nearest" });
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
      estado.fase !== "pronto"
    )
      return;
    setErro(null);
    setFase("protegendo");
    let protegido: string;
    try {
      protegido = (await proteger(pergunta)).texto;
    } catch (falha) {
      setFase("livre");
      setErro(
        `O filtro de dados pessoais falhou e nada foi enviado: ${falha instanceof Error ? falha.message : String(falha)}`,
      );
      return;
    }
    const chave = crypto.randomUUID();
    setTexto("");
    setTrocas((atuais) => [
      ...atuais,
      {
        chave,
        pergunta: protegido,
        etapas: [],
        trechos: [],
        desfecho: null,
        respostaId: null,
        avaliacao: null,
        falha: null,
      },
    ]);
    setFase("respondendo");
    try {
      const mensagens = await cliente.tutor.perguntar({
        texto: protegido,
        aulaId,
        conversaId,
      });
      for await (const mensagem of mensagens) {
        switch (mensagem.tipo) {
          case "etapa":
            if (mensagem.fase === "limite") setUso(mensagem.mensagem);
            atualizar(chave, (troca) => ({
              ...troca,
              etapas: [...troca.etapas, mensagem.mensagem],
            }));
            break;
          case "trecho":
            atualizar(chave, (troca) => ({
              ...troca,
              trechos: [...troca.trechos, mensagem.trecho],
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
            atualizar(chave, (troca) => ({
              ...troca,
              desfecho: mensagem.desfecho,
              respostaId: mensagem.respostaId,
            }));
            break;
          case "falhou":
            if (mensagem.causa === "conversa_nao_encontrada") {
              setConversaId(null);
            }
            atualizar(chave, (troca) => ({
              ...troca,
              falha: mensagemDaFalha[mensagem.causa],
            }));
            break;
        }
      }
    } catch (falha) {
      atualizar(chave, (troca) => ({
        ...troca,
        falha: `A pergunta não chegou ao fim: ${falha instanceof Error ? falha.message : String(falha)}`,
      }));
    } finally {
      setFase("livre");
    }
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
    try {
      const resultado = await cliente.tutor.apagarConversa({ conversaId });
      setApagando(false);
      if (resultado.agenda === "falhou") {
        setErro(
          "A conversa foi apagada, mas o cancelamento da retenção falhou.",
        );
      }
      setConversaId(null);
      setTrocas([]);
      setUso(null);
    } catch (causa) {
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
    } finally {
      setApagamentoEmAndamento(false);
    }
  };

  const ocupado = fase !== "livre" || apagamentoEmAndamento;
  const podeEnviar = estado.fase === "pronto" && !ocupado;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div
        className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto"
        aria-live="polite"
      >
        {trocas.length === 0 ? (
          <div className="flex flex-col gap-2 rounded-cartao bg-card p-5">
            <p className="font-bold">
              {aulaId === null
                ? "Pergunte sobre as aulas do seu pacote."
                : "Pergunte sobre esta aula ou sobre as outras do seu pacote."}
            </p>
            <p className="text-sm text-muted-foreground">
              O tutor responde só com o que está nas aulas e nos documentos de
              apoio, e mostra de onde tirou cada parte. Quando não encontra, ele
              diz.
            </p>
          </div>
        ) : null}
        {trocas.map((troca) => (
          <article key={troca.chave} className="flex flex-col gap-3">
            <div className="ml-auto max-w-[85%] rounded-cartao bg-primary px-5 py-3 text-primary-foreground superficie-escura">
              <h3 className="sr-only">Sua pergunta</h3>
              <TextoComTarjas
                texto={troca.pergunta}
                className="leading-relaxed"
              />
            </div>
            {troca.etapas.length === 0 ? null : (
              <ol className="flex flex-col gap-1 text-sm text-muted-foreground">
                {troca.etapas.map((etapa, indice) => (
                  <li key={indice} className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-2 size-1.5 shrink-0 rounded-redondo bg-cinza-300"
                    />
                    {etapa}
                  </li>
                ))}
              </ol>
            )}
            {troca.falha === null ? null : (
              <p
                role="alert"
                className="rounded-cartao bg-amarelo px-5 py-4 text-sm font-bold"
              >
                {troca.falha}
              </p>
            )}
            {troca.trechos.length === 0 ? null : (
              <Resposta
                troca={troca}
                aoAvaliar={(id, valor) => void avaliar(id, valor)}
              />
            )}
          </article>
        ))}
        <div ref={fimRef} />
      </div>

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
        className="flex flex-col gap-3"
      >
        <label htmlFor={idCampo} className="sr-only">
          Sua pergunta ao tutor
        </label>
        <Textarea
          id={idCampo}
          value={texto}
          maxLength={4000}
          onChange={(evento) => setTexto(evento.target.value)}
          onKeyDown={(evento) => {
            if (evento.key === "Enter" && !evento.shiftKey) {
              evento.preventDefault();
              evento.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder="Ex.: como preparo uma conversa difícil?"
          className="min-h-24"
        />
        <SituacaoFiltro estado={estado} tentarDeNovo={tentarDeNovo} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground" role="status">
            {fase === "protegendo"
              ? "Cobrindo dados pessoais antes de enviar…"
              : fase === "respondendo"
                ? "O tutor está respondendo…"
                : uso}
          </p>
          <div className="flex gap-2">
            {conversaId === null ? null : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setApagando(true)}
                disabled={ocupado}
              >
                <Trash2 aria-hidden />
                Apagar conversa
              </Button>
            )}
            <Button type="submit" disabled={!podeEnviar || texto.trim() === ""}>
              {ocupado ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : (
                <Send aria-hidden />
              )}
              Perguntar
            </Button>
          </div>
        </div>
      </form>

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
