import { useState, type FormEvent, type ReactNode } from "react";
import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";

import type {
  CursoId,
  CursoResumo,
  EmpresaId,
  Jornada,
  ObjetoPrioridade,
  Pilar,
  Sobrescrita,
} from "@mind/contrato";

import { TelaErro } from "@/componentes/estados";
import { corDoPilar } from "@/componentes/pilar";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/componentes/ui/select";
import { Textarea } from "@/componentes/ui/textarea";
import { chamar } from "@/contrato/erros";
import {
  indexarCatalogo,
  juntarAoCatalogo,
  type CursoComJornada,
} from "@/lib/catalogo";
import { formatarDataLonga, formatarPrazo } from "@/lib/formato";
import {
  autoriaDoPasso,
  paraQuemVale,
  textoOuFalha,
  fimDoDia,
  indexarMembros,
  textoOuNulo,
  type NomesDeMembros,
} from "@/lib/painel";
import { cn } from "@/lib/utils";
import { resultadoDe } from "@/lib/operacao-tela";

export const Route = createFileRoute("/admin/atribuicoes")({
  loader: async ({ context: { cliente, acesso } }) => {
    // Sem acesso ao painel, o layout mostra a falha no lugar desta tela.
    if (!acesso.ok) return { ok: false, erro: acesso.erro } as const;
    // Configuração guarda outras chaves também; esta tela lê só as duas dela.
    // A falha de qualquer leitura chega à tela como valor, com a causa.
    const leitura = await resultadoDe(() =>
      Promise.all([
        cliente.configuracao.sobrescritas({
          chave: "trilhaObrigatoria",
          alvo: null,
        }),
        cliente.configuracao.sobrescritas({
          chave: "prioridadeTrilha",
          alvo: null,
        }),
        cliente.conteudo.catalogo(),
        cliente.identidade.membrosDaEmpresa(),
      ]),
    );
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    const [obrigatorias, prioridades, catalogo, membros] = leitura.valor;
    return {
      ok: true,
      empresaId: acesso.empresa.id,
      obrigatorias,
      prioridades,
      catalogo,
      membros,
    } as const;
  },
  head: () => ({ meta: [{ title: "Atribuições · Painel da empresa" }] }),
  component: TelaAtribuicoes,
});

interface Contexto {
  readonly empresaId: EmpresaId;
  readonly cursos: ReadonlyMap<CursoId, CursoComJornada>;
  readonly jornadas: readonly Jornada[];
  readonly membros: NomesDeMembros;
  /** Aviso que fica na página: a linha que o mostraria pode sumir da lista. */
  readonly aoAvisar: (mensagem: string) => void;
}

/** O que uma linha da lista mostra de uma atribuição. */
interface Linha {
  readonly sobrescrita: Sobrescrita;
  readonly titulo: string;
  readonly pilar: Pilar;
  readonly detalhe: string;
}

/**
 * Junta o objeto de uma atribuição ao catálogo do pacote: o curso com a
 * jornada dele, ou a jornada. A tela não confere se a Configuração citou o
 * que o Conteúdo devolveu (§2.3); mostra o que os dois têm em comum.
 */
const juntarObjeto = (
  objeto: ObjetoPrioridade,
  jornadas: readonly {
    readonly jornada: Jornada;
    readonly cursos: readonly CursoResumo[];
  }[],
): readonly { readonly titulo: string; readonly pilar: Pilar }[] =>
  objeto.tipo === "curso"
    ? juntarAoCatalogo([objeto], jornadas).map(({ curso, jornada }) => ({
        titulo: curso.titulo,
        pilar: jornada.pilar,
      }))
    : jornadas
        .filter(({ jornada }) => jornada.id === objeto.jornadaId)
        .map(({ jornada }) => ({
          titulo: `Jornada ${jornada.nome}`,
          pilar: jornada.pilar,
        }));

function Remover({
  sobrescrita,
  titulo,
  paraQuem,
  aoAvisar,
}: {
  sobrescrita: Sobrescrita;
  paraQuem: string;
  aoAvisar: (mensagem: string) => void;
  titulo: string;
}) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const remover = async () => {
    setRemovendo(true);
    setErro(null);
    const resultado = await chamar(
      cliente.configuracao.removerSobrescrita({
        id: sobrescrita.id,
        alvo: sobrescrita.alvo,
      }),
    );
    setRemovendo(false);
    if (!resultado.ok) {
      setErro(`Não conseguimos remover: ${resultado.mensagem}`);
      return;
    }
    if (!resultado.valor.removida) {
      setAberto(false);
      aoAvisar(
        `“${titulo}” já não existia quando você pediu para remover. A lista foi atualizada.`,
      );
      await router.invalidate();
      return;
    }
    setAberto(false);
    await router.invalidate();
  };

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Remover ${titulo}`}
          title="Remover"
          className="text-coral-escuro hover:bg-coral/10 hover:text-coral-escuro max-sm:w-11 max-sm:px-0"
        >
          <Trash2 aria-hidden />
          <span className="sr-only sm:not-sr-only">Remover</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remover esta atribuição?</DialogTitle>
          <DialogDescription>
            {titulo} deixa de valer agora. Hoje vale para: {paraQuem}. O
            progresso de quem já começou não muda.
          </DialogDescription>
        </DialogHeader>
        {erro === null ? null : (
          <p
            role="alert"
            className="rounded-quadro bg-amarelo px-4 py-3 font-bold"
          >
            {erro}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setAberto(false)}>
            Manter
          </Button>
          <Button
            variant="destructive"
            onClick={() => void remover()}
            disabled={removendo}
          >
            {removendo ? "Removendo…" : "Remover"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinhaSobrescrita({
  linha: { sobrescrita, titulo, pilar, detalhe },
  contexto,
}: {
  linha: Linha;
  contexto: Contexto;
}) {
  return (
    <li className="flex flex-col gap-3 py-4 md:flex-row md:items-start md:justify-between md:gap-6">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex items-center gap-2 font-bold">
          <span
            aria-hidden
            className={cn(
              "size-2 shrink-0 rounded-redondo",
              corDoPilar[pilar].preenchimento,
            )}
          />
          {titulo}
        </p>
        <p className="text-sm">
          {textoOuFalha(paraQuemVale(sobrescrita.alvo, contexto.membros))} ·{" "}
          {detalhe}
        </p>
        <p className="text-sm text-muted-foreground">
          {sobrescrita.textoVisivel === null
            ? "O aluno vê o item sem o motivo."
            : `O aluno lê: “${sobrescrita.textoVisivel}”`}{" "}
          · {textoOuFalha(autoriaDoPasso(sobrescrita, contexto.membros))}
        </p>
      </div>
      {sobrescrita.alvo.camada === "global" ? (
        <p className="text-sm text-muted-foreground md:max-w-48">
          Definida pela plataforma para todas as empresas.
        </p>
      ) : (
        <Remover
          sobrescrita={sobrescrita}
          titulo={titulo}
          paraQuem={textoOuFalha(
            paraQuemVale(sobrescrita.alvo, contexto.membros),
          )}
          aoAvisar={contexto.aoAvisar}
        />
      )}
    </li>
  );
}

/** Feedback de um formulário: o erro com a causa, ou o que ficou gravado. */
function Retorno({
  erro,
  feito,
}: {
  erro: string | null;
  feito: string | null;
}) {
  if (erro !== null) {
    return (
      <p role="alert" className="rounded-quadro bg-amarelo px-4 py-3 font-bold">
        {erro}
      </p>
    );
  }
  if (feito !== null) {
    return (
      <p
        role="status"
        className="rounded-quadro bg-check-16 px-4 py-3 font-bold"
      >
        {feito}
      </p>
    );
  }
  return null;
}

function NovaObrigatoria({
  contexto,
  aoGravar,
}: {
  contexto: Contexto;
  aoGravar: (mensagem: string) => void;
}) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [cursoId, setCursoId] = useState("");
  const [prazo, setPrazo] = useState("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    const escolhido = [...contexto.cursos.values()].find(
      (item) => item.curso.id === cursoId,
    );
    if (escolhido === undefined) {
      setErro("Escolha o curso.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await chamar(
      cliente.configuracao.gravarSobrescrita({
        alvo: { camada: "empresa", empresaId: contexto.empresaId },
        dado: {
          chave: "trilhaObrigatoria",
          valor: {
            objeto: { tipo: "curso", cursoId: escolhido.curso.id },
            prazoEm: prazo,
          },
        },
        expiraEm: null,
        textoVisivel: textoOuNulo(texto),
      }),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(`Não conseguimos gravar: ${resultado.mensagem}`);
      return;
    }
    aoGravar(
      `${escolhido.curso.titulo} é obrigatório para toda a empresa até ${formatarDataLonga(prazo)}.`,
    );
    setCursoId("");
    setPrazo("");
    setTexto("");
    await router.invalidate();
  };

  return (
    <form
      onSubmit={(evento) => void enviar(evento)}
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="obrigatoria-curso">Curso</Label>
          <Select value={cursoId} onValueChange={setCursoId} required>
            <SelectTrigger id="obrigatoria-curso">
              <SelectValue placeholder="Escolha um curso do pacote" />
            </SelectTrigger>
            <SelectContent>
              {[...contexto.cursos.values()].map(({ curso }) => (
                <SelectItem key={curso.id} value={curso.id}>
                  {curso.titulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="obrigatoria-prazo">Prazo</Label>
          <Input
            id="obrigatoria-prazo"
            type="date"
            value={prazo}
            onChange={(evento) => setPrazo(evento.target.value)}
            required
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="obrigatoria-texto">
          Motivo que o aluno lê (opcional)
        </Label>
        <Textarea
          id="obrigatoria-texto"
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
          placeholder="Em branco, o curso aparece como obrigatório sem dizer por quê."
        />
      </div>
      <Retorno erro={erro} feito={null} />
      <Button type="submit" className="w-fit" disabled={enviando}>
        {enviando ? "Gravando…" : "Gravar obrigatória"}
      </Button>
    </form>
  );
}

function NovaPrioridade({
  contexto,
  aoGravar,
}: {
  contexto: Contexto;
  aoGravar: (mensagem: string) => void;
}) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [objeto, setObjeto] = useState("");
  const [peso, setPeso] = useState("");
  const [validade, setValidade] = useState("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const escolhido = (() => {
    const [tipo, id] = objeto.split(":");
    if (tipo === "curso") {
      const item = [...contexto.cursos.values()].find((c) => c.curso.id === id);
      return item === undefined
        ? null
        : {
            nome: item.curso.titulo,
            objeto: { tipo: "curso" as const, cursoId: item.curso.id },
          };
    }
    if (tipo === "jornada") {
      const jornada = contexto.jornadas.find((j) => j.id === id);
      return jornada === undefined
        ? null
        : {
            nome: `Jornada ${jornada.nome}`,
            objeto: { tipo: "jornada" as const, jornadaId: jornada.id },
          };
    }
    return null;
  })();

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (escolhido === null) {
      setErro("Escolha o curso ou a jornada.");
      return;
    }
    const prioridade = Number(peso);
    if (peso.trim().length === 0 || !Number.isFinite(prioridade)) {
      setErro("O peso precisa ser um número.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await chamar(
      cliente.configuracao.gravarSobrescrita({
        alvo: { camada: "empresa", empresaId: contexto.empresaId },
        dado: {
          chave: "prioridadeTrilha",
          valor: { objeto: escolhido.objeto, prioridade },
        },
        expiraEm: validade.length === 0 ? null : fimDoDia(validade),
        textoVisivel: textoOuNulo(texto),
      }),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(`Não conseguimos gravar: ${resultado.mensagem}`);
      return;
    }
    aoGravar(
      `${escolhido.nome} sobe no catálogo de toda a empresa${validade.length === 0 ? "" : ` até ${formatarDataLonga(validade)}`}.`,
    );
    setObjeto("");
    setValidade("");
    setTexto("");
    await router.invalidate();
  };

  return (
    <form
      onSubmit={(evento) => void enviar(evento)}
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 md:grid-cols-3">
        <div className="flex flex-col gap-2 md:col-span-3">
          <Label htmlFor="prioridade-objeto">Curso ou jornada</Label>
          <Select value={objeto} onValueChange={setObjeto} required>
            <SelectTrigger id="prioridade-objeto">
              <SelectValue placeholder="Escolha o que aparece primeiro" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Jornadas</SelectLabel>
                {contexto.jornadas.map((jornada) => (
                  <SelectItem key={jornada.id} value={`jornada:${jornada.id}`}>
                    Jornada {jornada.nome}
                  </SelectItem>
                ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>Cursos</SelectLabel>
                {[...contexto.cursos.values()].map(({ curso }) => (
                  <SelectItem key={curso.id} value={`curso:${curso.id}`}>
                    {curso.titulo}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="prioridade-peso">Peso (maior aparece antes)</Label>
          <Input
            id="prioridade-peso"
            type="number"
            inputMode="decimal"
            value={peso}
            onChange={(evento) => setPeso(evento.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-2 md:col-span-2">
          <Label htmlFor="prioridade-validade">Vale até (opcional)</Label>
          <Input
            id="prioridade-validade"
            type="date"
            value={validade}
            onChange={(evento) => setValidade(evento.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="prioridade-texto">
          Motivo que o aluno lê (opcional)
        </Label>
        <Textarea
          id="prioridade-texto"
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
          placeholder="Em branco, o item sobe sem dizer por quê."
        />
      </div>
      <Retorno erro={erro} feito={null} />
      <Button type="submit" className="w-fit" disabled={enviando}>
        {enviando ? "Gravando…" : "Gravar prioridade"}
      </Button>
    </form>
  );
}

/** O formulário de criar fica num diálogo: a página mostra só o que existe. */
function NovaEmDialogo({
  rotulo,
  titulo,
  descricao,
  formulario,
  aoGravar,
}: {
  rotulo: string;
  titulo: string;
  descricao: string;
  formulario: (aoGravar: (mensagem: string) => void) => ReactNode;
  aoGravar: (mensagem: string) => void;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="max-sm:w-11 max-sm:px-0"
          title={rotulo}
        >
          <Plus aria-hidden />
          <span className="sr-only sm:not-sr-only">{rotulo}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        {formulario((mensagem) => {
          aoGravar(mensagem);
          setAberto(false);
        })}
      </DialogContent>
    </Dialog>
  );
}

/** Cabeçalho de uma seção do painel: título à esquerda, ação à direita. */
function TopoDaSecao({ titulo, acao }: { titulo: string; acao: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-titulo-3">{titulo}</h2>
      {acao}
    </div>
  );
}

function TelaAtribuicoes() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <AtribuicoesCarregadas dados={dados} />;
}

function AtribuicoesCarregadas({
  dados: { empresaId, obrigatorias, prioridades, catalogo, membros },
}: {
  dados: Extract<(typeof Route)["types"]["loaderData"], { ok: true }>;
}) {
  const [aviso, setAviso] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const contexto: Contexto = {
    empresaId,
    cursos: indexarCatalogo(catalogo.jornadas),
    jornadas: catalogo.jornadas.map(({ jornada }) => jornada),
    membros: indexarMembros(membros),
    aoAvisar: setAviso,
  };
  // Cada lista veio pedida pela própria chave: a linha lê o valor dela.
  const linhasObrigatorias: readonly Linha[] = obrigatorias.flatMap(
    (sobrescrita) => {
      const { dado } = sobrescrita;
      return dado.chave === "trilhaObrigatoria"
        ? juntarObjeto(dado.valor.objeto, catalogo.jornadas).map(
            ({ titulo, pilar }) => ({
              sobrescrita,
              titulo,
              pilar,
              detalhe: `Prazo ${formatarPrazo(dado.valor.prazoEm)}`,
            }),
          )
        : [];
    },
  );
  const linhasPrioridades: readonly Linha[] = prioridades.flatMap(
    (sobrescrita) => {
      const { dado } = sobrescrita;
      return dado.chave === "prioridadeTrilha"
        ? juntarObjeto(dado.valor.objeto, catalogo.jornadas).map(
            ({ titulo, pilar }) => ({
              sobrescrita,
              titulo,
              pilar,
              detalhe: `Peso ${dado.valor.prioridade}${sobrescrita.expiraEm === null ? ", sem validade" : `, vale até ${formatarDataLonga(sobrescrita.expiraEm)}`}`,
            }),
          )
        : [];
    },
  );
  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <CabecalhoPainel
        titulo="Atribuições"
        descricao="O que a empresa pede com prazo e o que aparece primeiro para quem estuda."
      />

      {feito === null ? null : (
        <p
          role="status"
          className="rounded-quadro bg-check-16 px-4 py-3 font-bold"
        >
          {feito}
        </p>
      )}

      {aviso === null ? null : (
        <p
          role="status"
          className="rounded-quadro bg-amarelo px-4 py-3 font-bold"
        >
          {aviso}
        </p>
      )}

      <Card className="gap-4 p-6 md:p-8">
        <TopoDaSecao
          titulo="Trilhas obrigatórias"
          acao={
            <NovaEmDialogo
              rotulo="Nova obrigatória"
              titulo="Nova trilha obrigatória"
              descricao="Vale para toda a empresa. Para uma pessoa só, atribua pela tela dela em Alunos."
              aoGravar={setFeito}
              formulario={(aoGravar) => (
                <NovaObrigatoria contexto={contexto} aoGravar={aoGravar} />
              )}
            />
          }
        />
        {linhasObrigatorias.length === 0 ? (
          <p className="text-muted-foreground">
            Nenhuma trilha obrigatória. Use “Nova obrigatória” para pedir um
            curso com prazo.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {linhasObrigatorias.map((linha) => (
              <LinhaSobrescrita
                key={linha.sobrescrita.id}
                linha={linha}
                contexto={contexto}
              />
            ))}
          </ul>
        )}
      </Card>

      <Card className="gap-4 p-6 md:p-8">
        <TopoDaSecao
          titulo="Prioridades"
          acao={
            <NovaEmDialogo
              rotulo="Nova prioridade"
              titulo="Nova prioridade"
              descricao="O que aparece primeiro para quem estuda, em toda a empresa."
              aoGravar={setFeito}
              formulario={(aoGravar) => (
                <NovaPrioridade contexto={contexto} aoGravar={aoGravar} />
              )}
            />
          }
        />
        {linhasPrioridades.length === 0 ? (
          <p className="text-muted-foreground">
            Nenhuma prioridade. Use “Nova prioridade” para pôr um curso ou uma
            jornada no topo.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {linhasPrioridades.map((linha) => (
              <LinhaSobrescrita
                key={linha.sobrescrita.id}
                linha={linha}
                contexto={contexto}
              />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
