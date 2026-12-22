import { useId, useState, type FormEvent } from "react";
import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import { ORPCError } from "@orpc/client";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  Copy,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Webhook,
} from "lucide-react";

import {
  chaveWebhookSchema,
  escopoChaveApiSchema,
  nomeChaveApiMaximo,
  tipoEventoSaidaSchema,
  type ChaveApi,
  type ChaveApiCriada,
  type DestinoWebhook,
  type EntregaWebhook,
  type EscopoChaveApi,
  type TipoEventoSaida,
} from "@mind/contrato";

import { Badge } from "@/componentes/ui/badge";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Checkbox } from "@/componentes/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/componentes/ui/dialog";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/componentes/ui/table";
import { chamar, type ResultadoChamada } from "@/contrato/erros";
import { formatarDataCurta, formatarHora } from "@/lib/formato";
import { resultadoDe } from "@/lib/operacao-tela";
import { rotuloDoEscopo, rotuloDoEventoSaida } from "@/lib/painel";
import { cn } from "@/lib/utils";
import { TelaErro } from "@/componentes/estados";

export const Route = createFileRoute("/admin/integracoes")({
  loader: async ({ context: { cliente } }) => {
    // A falha de qualquer leitura chega à tela como valor, com a causa.
    const leitura = await resultadoDe(async () => {
      const [chaves, destinos] = await Promise.all([
        cliente.identidade.chavesApi.listar(),
        cliente.integracoes.destinos.listar({}),
      ]);
      // Integrações é dona das entregas; uma leitura por destino, que já volta
      // junto do destino a que se refere.
      const destinosComEntregas = await Promise.all(
        destinos.map(async (destino) => ({
          destino,
          entregas: await cliente.integracoes.entregas({
            destinoId: destino.id,
          }),
        })),
      );
      return { chaves, destinos: destinosComEntregas };
    });
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    return { ok: true, ...leitura.valor } as const;
  },
  head: () => ({ meta: [{ title: "Integrações · Painel da empresa" }] }),
  component: TelaIntegracoes,
});

/**
 * O cadastro e a troca de segredo podem falhar porque a proteção dos segredos
 * está fora do ar. Esse erro é só destas duas ações: `chamar` o devolve como
 * `OUTRA_FALHA`, e aqui ele ganha o código próprio.
 */
async function chamarComSegredo<T>(
  promessa: Promise<T>,
): Promise<
  | ResultadoChamada<T>
  | { ok: false; codigo: "PROTECAO_WEBHOOK_INDISPONIVEL"; mensagem: string }
> {
  const resultado = await chamar(promessa);
  if (
    !resultado.ok &&
    resultado.codigo === "OUTRA_FALHA" &&
    resultado.erro instanceof ORPCError &&
    resultado.erro.defined &&
    resultado.erro.code === "PROTECAO_WEBHOOK_INDISPONIVEL"
  ) {
    return {
      ok: false,
      codigo: "PROTECAO_WEBHOOK_INDISPONIVEL",
      mensagem: resultado.mensagem,
    } as const;
  }
  return resultado;
}

const avisoProtecaoIndisponivel =
  "A proteção dos segredos está fora do ar agora. O que você preencheu continua aqui; tente de novo em alguns minutos.";

/** 32 bytes aleatórios em base64url, sem padding: 43 caracteres. */
function gerarSegredo() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

const avisoUrlDestino =
  "Use um endereço HTTPS, sem usuário, senha ou # no fim.";

/** A mesma regra do contrato para o endereço, conferida antes de enviar. */
function urlDestinoValida(texto: string) {
  if (!URL.canParse(texto)) return false;
  const { protocol, username, password, hash } = new URL(texto);
  return (
    protocol === "https:" && username === "" && password === "" && hash === ""
  );
}

/** Erro do segredo antes de enviar, ou null quando ele é válido. */
function erroDoSegredo(segredo: string) {
  return chaveWebhookSchema.safeParse(segredo).success
    ? null
    : "O segredo precisa ter 43 caracteres: 32 bytes em base64url, sem = no fim. Use “Gerar” para criar um.";
}

/**
 * Campo do segredo do destino. Só existe no estado do formulário: sem `name`,
 * para nunca ir a uma URL, e sem preenchimento automático.
 */
function CampoSegredo({
  id,
  valor,
  aoMudar,
}: {
  id: string;
  valor: string;
  aoMudar: (valor: string) => void;
}) {
  const [copia, setCopia] = useState<
    | { readonly estado: "parado" | "copiado" }
    | { readonly estado: "falhou"; readonly motivo: string }
  >({ estado: "parado" });
  const ajuda = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Segredo de assinatura</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id={id}
          type="password"
          autoComplete="off"
          spellCheck={false}
          aria-describedby={ajuda}
          value={valor}
          onChange={(evento) => {
            setCopia({ estado: "parado" });
            aoMudar(evento.target.value);
          }}
          required
          className="font-mono"
        />
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setCopia({ estado: "parado" });
              aoMudar(gerarSegredo());
            }}
          >
            Gerar
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={valor === ""}
            onClick={() =>
              void resultadoDe(() => navigator.clipboard.writeText(valor)).then(
                (resultado) =>
                  setCopia(
                    resultado.ok
                      ? { estado: "copiado" }
                      : { estado: "falhou", motivo: resultado.falha.message },
                  ),
              )
            }
          >
            <Copy aria-hidden />
            {copia.estado === "copiado" && valor !== "" ? "Copiado" : "Copiar"}
          </Button>
        </div>
      </div>
      {copia.estado === "falhou" ? (
        <p role="alert" className="text-sm font-bold">
          Não deu para copiar o segredo: {copia.motivo}
        </p>
      ) : null}
      <p id={ajuda} className="text-sm text-muted-foreground">
        Cada envio vai assinado com este segredo. Guarde-o no sistema que recebe
        os eventos: depois de salvo, ele não aparece mais aqui.
      </p>
    </div>
  );
}

function Retorno({ erro }: { erro: string | null }) {
  return erro === null ? null : (
    <p role="alert" className="rounded-quadro bg-amarelo px-4 py-3 font-bold">
      {erro}
    </p>
  );
}

/** Lista de caixas de marcar de um conjunto fechado, com o rótulo de cada valor. */
function Marcar<T extends string>({
  legenda,
  opcoes,
  rotulos,
  marcados,
  aoMudar,
}: {
  legenda: string;
  opcoes: readonly T[];
  rotulos: Record<T, string>;
  marcados: readonly T[];
  aoMudar: (marcados: readonly T[]) => void;
}) {
  const base = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-1 text-sm font-bold">{legenda}</legend>
      {opcoes.map((opcao) => {
        const id = `${base}-${opcao}`;
        const marcado = marcados.includes(opcao);
        return (
          <div key={opcao} className="flex min-h-11 items-center gap-3">
            <Checkbox
              id={id}
              className="rounded-[6px]"
              checked={marcado}
              onCheckedChange={(valor) =>
                aoMudar(
                  valor === true
                    ? [...marcados, opcao]
                    : marcados.filter((item) => item !== opcao),
                )
              }
            />
            <Label htmlFor={id} className="font-medium">
              {rotulos[opcao]}
            </Label>
          </div>
        );
      })}
    </fieldset>
  );
}

function ChaveCriadaUmaVez({ criada }: { criada: ChaveApiCriada }) {
  const [copiada, setCopiada] = useState<"sim" | "falhou" | "nao">("nao");
  const copiar = async () => {
    const [falha] = await Promise.allSettled([
      navigator.clipboard.writeText(criada.chave),
    ]);
    setCopiada(falha.status === "fulfilled" ? "sim" : "falhou");
  };
  return (
    <div className="flex flex-col gap-3 rounded-quadro bg-amarelo p-4">
      <p className="font-bold">
        Copie a chave “{criada.nome}” agora. Ela não aparece de novo.
      </p>
      <code className="overflow-x-auto rounded-quadro bg-card px-4 py-3 text-sm break-all">
        {criada.chave}
      </code>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => void copiar()}>
          <Copy aria-hidden />
          Copiar chave
        </Button>
        <span role="status" className="text-sm font-bold">
          {copiada === "sim"
            ? "Copiada."
            : copiada === "falhou"
              ? "O navegador não deixou copiar. Selecione o texto e copie."
              : null}
        </span>
      </div>
    </div>
  );
}

function NovaChave() {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [escopos, setEscopos] = useState<readonly EscopoChaveApi[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [criada, setCriada] = useState<ChaveApiCriada | null>(null);

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (escopos.length === 0) {
      setErro("Marque ao menos um escopo.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await chamar(
      cliente.identidade.chavesApi.criar({ nome: nome.trim(), escopos }),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(`Não conseguimos criar a chave: ${resultado.mensagem}`);
      return;
    }
    setCriada(resultado.valor);
    setNome("");
    setEscopos([]);
    await router.invalidate();
  };

  // Fechar por qualquer caminho tira a chave da tela: ela aparece uma vez só.
  const fechar = () => {
    setAberto(false);
    setCriada(null);
    setErro(null);
  };

  return (
    <Dialog
      open={aberto}
      onOpenChange={(valor) => (valor ? setAberto(true) : fechar())}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="max-sm:w-11 max-sm:px-0"
          title="Nova chave"
        >
          <Plus aria-hidden />
          <span className="sr-only sm:not-sr-only">Nova chave</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova chave de API</DialogTitle>
          <DialogDescription>
            A chave dá a um sistema da empresa só os escopos marcados aqui.
          </DialogDescription>
        </DialogHeader>
        {criada === null ? (
          <form
            onSubmit={(evento) => void enviar(evento)}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="chave-nome">Nome</Label>
              <Input
                id="chave-nome"
                value={nome}
                maxLength={nomeChaveApiMaximo}
                onChange={(evento) => setNome(evento.target.value)}
                placeholder="Ex.: Sistema de RH"
                required
              />
            </div>
            <Marcar
              legenda="Escopos"
              opcoes={escopoChaveApiSchema.options}
              rotulos={rotuloDoEscopo}
              marcados={escopos}
              aoMudar={setEscopos}
            />
            <Retorno erro={erro} />
            <DialogFooter>
              <Button type="submit" disabled={enviando}>
                {enviando ? "Criando…" : "Criar chave"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <>
            <ChaveCriadaUmaVez criada={criada} />
            <DialogFooter>
              <Button onClick={fechar}>Já copiei</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Confirmar({
  rotuloBotao,
  titulo,
  descricao,
  confirmar,
  acao,
}: {
  rotuloBotao: string;
  titulo: string;
  descricao: string;
  confirmar: string;
  acao: () => Promise<{ ok: true } | { ok: false; mensagem: string }>;
}) {
  const [aberto, setAberto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const executar = async () => {
    setEnviando(true);
    setErro(null);
    const resultado = await acao();
    setEnviando(false);
    if (!resultado.ok) {
      setErro(resultado.mensagem);
      return;
    }
    setAberto(false);
  };
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`${rotuloBotao}: ${titulo}`}
          title={rotuloBotao}
          className="text-coral-escuro hover:bg-coral/10 hover:text-coral-escuro"
        >
          <Trash2 aria-hidden />
          {rotuloBotao}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        <Retorno erro={erro} />
        <DialogFooter>
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={() => void executar()}
            disabled={enviando}
          >
            {enviando ? "Aguarde…" : confirmar}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinhaChave({ chave }: { chave: ChaveApi }) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  return (
    <li className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between md:gap-6">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-bold">{chave.nome}</p>
        <p className="text-sm text-muted-foreground">
          <code>{chave.prefixo}…</code> · criada em{" "}
          {formatarDataCurta(chave.criadaEm)} ·{" "}
          {chave.ultimoUsoEm === null
            ? "nunca usada"
            : `último uso em ${formatarDataCurta(chave.ultimoUsoEm)}`}
        </p>
        <ul className="flex flex-wrap gap-2 pt-1">
          {chave.escopos.map((escopo) => (
            <li key={escopo}>
              <Badge variant="outline">{rotuloDoEscopo[escopo]}</Badge>
            </li>
          ))}
        </ul>
      </div>
      <Confirmar
        rotuloBotao="Revogar"
        titulo={`Revogar a chave “${chave.nome}”?`}
        descricao="Os sistemas que usam esta chave perdem o acesso na hora. Não dá para desfazer; para voltar, crie outra chave."
        confirmar="Revogar"
        acao={async () => {
          const resultado = await chamar(
            cliente.identidade.chavesApi.revogar({ id: chave.id }),
          );
          if (!resultado.ok) {
            return {
              ok: false,
              mensagem: `Não conseguimos revogar: ${resultado.mensagem}`,
            };
          }
          await router.invalidate();
          return { ok: true };
        }}
      />
    </li>
  );
}

const corDaSituacao: Record<EntregaWebhook["situacao"], string> = {
  aguardando: "bg-muted",
  entregue: "bg-check-16",
  falhou: "bg-amarelo",
  tentando: "bg-muted",
  cancelada: "bg-muted",
  esgotada: "bg-amarelo",
};
const rotuloDaSituacao: Record<EntregaWebhook["situacao"], string> = {
  aguardando: "Aguardando",
  entregue: "Entregue",
  falhou: "Falhou",
  tentando: "Tentando",
  cancelada: "Cancelada",
  esgotada: "Tentativas esgotadas",
};
const rotuloDoResultado: Record<
  NonNullable<EntregaWebhook["historicoTentativas"][number]["resultado"]>,
  string
> = {
  entregue: "Entregue",
  entregue_falha_liberacao: "Entregue; falha ao liberar resposta",
  http: "Resposta HTTP de falha",
  http_falha_liberacao: "Resposta HTTP de falha; falha ao liberar resposta",
  transporte: "Falha de transporte",
  assinatura_importar_chave: "Falha ao importar chave de assinatura",
  assinatura_assinar: "Falha ao assinar",
  assinatura_preparar_requisicao: "Falha ao preparar requisição",
  transporte_abortado: "Transporte interrompido",
  transporte_rede: "Falha de rede",
  transporte_type_error: "Transporte (TypeError)",
  prazo: "Prazo esgotado",
  protecao_validar_chave: "Chave de proteção inválida",
  protecao_importar_chave: "Falha ao importar chave de proteção",
  protecao_selar: "Falha ao proteger segredo",
  segredo_validar_envelope: "Formato do segredo protegido inválido",
  segredo_autenticar_envelope: "Falha ao autenticar segredo protegido",
  cancelada: "Cancelada",
  encerrada_por_nova_tentativa: "Encerrada por nova tentativa",
  encerrada_por_entrega: "Encerrada por entrega confirmada",
  esgotada: "Tentativas esgotadas",
};

function Entregas({ entregas }: { entregas: readonly EntregaWebhook[] }) {
  if (entregas.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nenhuma entrega para este destino ainda.
      </p>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Evento</TableHead>
          <TableHead>Situação</TableHead>
          <TableHead>Tentativas</TableHead>
          <TableHead>Última tentativa</TableHead>
          <TableHead>Resposta da entrega</TableHead>
          <TableHead>Histórico das tentativas</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {entregas.map((entrega) => (
          <TableRow key={entrega.id}>
            <TableCell>{rotuloDoEventoSaida[entrega.tipo]}</TableCell>
            <TableCell>
              <Badge
                className={cn(
                  "text-foreground",
                  corDaSituacao[entrega.situacao],
                )}
              >
                {rotuloDaSituacao[entrega.situacao]}
              </Badge>
            </TableCell>
            <TableCell>{entrega.tentativas}</TableCell>
            <TableCell className="whitespace-nowrap">
              {entrega.ultimaTentativaEm === null
                ? "Ainda não iniciada"
                : `${formatarDataCurta(entrega.ultimaTentativaEm)}, ${formatarHora(entrega.ultimaTentativaEm)}`}
            </TableCell>
            <TableCell>
              {entrega.codigoResposta === null
                ? "Sem resposta"
                : `HTTP ${entrega.codigoResposta}`}
            </TableCell>
            <TableCell>
              <ul>
                {entrega.historicoTentativas.map((tentativa) => (
                  <li key={tentativa.numero}>
                    {tentativa.numero}:{" "}
                    {tentativa.resultado === null
                      ? "Em andamento"
                      : rotuloDoResultado[tentativa.resultado]}
                    {tentativa.codigoResposta === null
                      ? ""
                      : ` (HTTP ${tentativa.codigoResposta})`}
                  </li>
                ))}
              </ul>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function EventosDoDestino({ destino }: { destino: DestinoWebhook }) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [eventos, setEventos] = useState<readonly TipoEventoSaida[]>(
    destino.eventos,
  );
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  if (!editando) {
    return (
      <div className="flex flex-col gap-2">
        <ul className="flex flex-wrap gap-2">
          {destino.eventos.length === 0 ? (
            <li className="text-sm text-muted-foreground">
              Nenhum evento escolhido.
            </li>
          ) : (
            destino.eventos.map((tipo) => (
              <li key={tipo}>
                <Badge variant="outline">{rotuloDoEventoSaida[tipo]}</Badge>
              </li>
            ))
          )}
        </ul>
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() => setEditando(true)}
        >
          <Pencil aria-hidden />
          Editar eventos
        </Button>
      </div>
    );
  }

  const salvar = async (evento: FormEvent) => {
    evento.preventDefault();
    setEnviando(true);
    setErro(null);
    const resultado = await chamar(
      cliente.integracoes.destinos.alterarEventos({
        destinoId: destino.id,
        eventos,
      }),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(`Não conseguimos salvar: ${resultado.mensagem}`);
      return;
    }
    setEditando(false);
    await router.invalidate();
  };

  return (
    <form
      onSubmit={(evento) => void salvar(evento)}
      className="flex flex-col gap-3"
    >
      <Marcar
        legenda="Eventos enviados a este destino"
        opcoes={tipoEventoSaidaSchema.options}
        rotulos={rotuloDoEventoSaida}
        marcados={eventos}
        aoMudar={setEventos}
      />
      <Retorno erro={erro} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="sm" disabled={enviando}>
          {enviando ? "Salvando…" : "Salvar eventos"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setEventos(destino.eventos);
            setEditando(false);
          }}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function TrocarSegredo({ destino }: { destino: DestinoWebhook }) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [segredo, setSegredo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const fechar = () => {
    setAberto(false);
    setSegredo("");
    setErro(null);
  };

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    const invalido = erroDoSegredo(segredo);
    if (invalido !== null) {
      setErro(invalido);
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await chamarComSegredo(
      cliente.integracoes.destinos.rotacionarSegredo({
        destinoId: destino.id,
        segredo,
      }),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(
        resultado.codigo === "PROTECAO_WEBHOOK_INDISPONIVEL"
          ? avisoProtecaoIndisponivel
          : `Não conseguimos trocar o segredo: ${resultado.mensagem}`,
      );
      return;
    }
    fechar();
    await router.invalidate();
  };

  return (
    <Dialog
      open={aberto}
      onOpenChange={(valor) => (valor ? setAberto(true) : fechar())}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={`Trocar o segredo do destino ${destino.url}`}
        >
          <RefreshCw aria-hidden />
          Trocar segredo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          onSubmit={(evento) => void enviar(evento)}
          className="flex flex-col gap-4"
        >
          <DialogHeader>
            <DialogTitle>Trocar o segredo deste destino</DialogTitle>
            <DialogDescription className="break-all">
              Os próximos envios para {destino.url} saem assinados com o novo
              segredo. Atualize o sistema que recebe ao mesmo tempo.
            </DialogDescription>
          </DialogHeader>
          <CampoSegredo
            id={`segredo-${destino.id}`}
            valor={segredo}
            aoMudar={setSegredo}
          />
          <Retorno erro={erro} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {enviando ? "Trocando…" : "Trocar segredo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NovoDestino() {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [url, setUrl] = useState("");
  const [eventos, setEventos] = useState<readonly TipoEventoSaida[]>([]);
  const [segredo, setSegredo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (!urlDestinoValida(url.trim())) {
      setErro(avisoUrlDestino);
      return;
    }
    const invalido = erroDoSegredo(segredo);
    if (invalido !== null) {
      setErro(invalido);
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await chamarComSegredo(
      cliente.integracoes.destinos.cadastrar({
        url: url.trim(),
        eventos,
        segredo,
      }),
    );
    setEnviando(false);
    // Em erro, nada é limpo: a pessoa corrige e tenta de novo.
    if (!resultado.ok) {
      setErro(
        resultado.codigo === "PROTECAO_WEBHOOK_INDISPONIVEL"
          ? avisoProtecaoIndisponivel
          : resultado.codigo === "ENTRADA_INVALIDA"
            ? avisoUrlDestino
            : `Não conseguimos cadastrar: ${resultado.mensagem}`,
      );
      return;
    }
    setUrl("");
    setEventos([]);
    setSegredo("");
    setAberto(false);
    await router.invalidate();
  };

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="max-sm:w-11 max-sm:px-0"
          title="Novo destino"
        >
          <Plus aria-hidden />
          <span className="sr-only sm:not-sr-only">Novo destino</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Novo destino de webhook</DialogTitle>
          <DialogDescription>
            O endereço recebe os eventos marcados, assinados com o segredo.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(evento) => void enviar(evento)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="destino-url">Endereço que recebe os eventos</Label>
            <Input
              id="destino-url"
              type="url"
              inputMode="url"
              value={url}
              onChange={(evento) => setUrl(evento.target.value)}
              placeholder="https://"
              required
            />
          </div>
          <CampoSegredo
            id="destino-segredo"
            valor={segredo}
            aoMudar={setSegredo}
          />
          <Marcar
            legenda="Eventos enviados"
            opcoes={tipoEventoSaidaSchema.options}
            rotulos={rotuloDoEventoSaida}
            marcados={eventos}
            aoMudar={setEventos}
          />
          <Retorno erro={erro} />
          <Button type="submit" className="w-fit" disabled={enviando}>
            {enviando ? "Cadastrando…" : "Cadastrar destino"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TelaIntegracoes() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <Integracoes chaves={dados.chaves} destinos={dados.destinos} />;
}

function Integracoes({
  chaves,
  destinos,
}: Omit<Extract<(typeof Route)["types"]["loaderData"], { ok: true }>, "ok">) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <CabecalhoPainel
        titulo="Integrações"
        descricao="Chaves de API e destinos que recebem os eventos de aprendizagem."
      />

      <Card className="gap-4 p-6 md:p-8">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="flex items-center gap-2 text-titulo-3">
              <KeyRound aria-hidden className="size-5" />
              Chaves de API
            </h2>
            <p className="text-sm text-muted-foreground">
              Cada chave tem só os escopos que você marcar.
            </p>
          </div>
          <NovaChave />
        </div>
        {chaves.length === 0 ? (
          <p className="text-muted-foreground">Nenhuma chave ativa.</p>
        ) : (
          <ul className="divide-y divide-border">
            {chaves.map((chave) => (
              <LinhaChave key={chave.id} chave={chave} />
            ))}
          </ul>
        )}
      </Card>

      <Card className="gap-4 p-6 md:p-8">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="flex items-center gap-2 text-titulo-3">
              <Webhook aria-hidden className="size-5" />
              Destinos de webhook
            </h2>
            <p className="text-sm text-muted-foreground">
              Uma entrega que falha fica registrada com a resposta do destino.
            </p>
          </div>
          <NovoDestino />
        </div>
        {destinos.length === 0 ? (
          <p className="text-muted-foreground">Nenhum destino cadastrado.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {destinos.map(({ destino, entregas: lista }) => {
              return (
                <li
                  key={destino.id}
                  className="flex flex-col gap-4 rounded-quadro bg-background p-4 md:p-6"
                >
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="font-bold break-all">{destino.url}</p>
                      <p className="text-sm text-muted-foreground">
                        Cadastrado em {formatarDataCurta(destino.criadoEm)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <TrocarSegredo destino={destino} />
                      <Confirmar
                        rotuloBotao="Remover"
                        titulo={`Remover o destino ${destino.url}?`}
                        descricao="Os próximos eventos deixam de ir para este endereço."
                        confirmar="Remover destino"
                        acao={async () => {
                          const resultado = await chamar(
                            cliente.integracoes.destinos.remover({
                              destinoId: destino.id,
                            }),
                          );
                          if (!resultado.ok) {
                            return {
                              ok: false,
                              mensagem: `Não conseguimos remover: ${resultado.mensagem}`,
                            };
                          }
                          await router.invalidate();
                          return { ok: true };
                        }}
                      />
                    </div>
                  </div>
                  <EventosDoDestino destino={destino} />
                  <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-bold">Entregas</h3>
                    <Entregas entregas={lista} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
