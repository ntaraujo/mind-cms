import { useState, type FormEvent, type ReactNode } from "react";
import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";

import type { CursoId, Jornada, Sobrescrita } from "@mind/contrato";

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
import { indexarCatalogo, type CursoComJornada } from "@/lib/catalogo";
import { formatarDataLonga, formatarPrazo } from "@/lib/formato";
import {
  autoriaDoPasso,
  paraQuemVale,
  fimDoDia,
  indexarMembros,
  textoOuNulo,
  type NomesDeMembros,
} from "@/lib/painel";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/atribuicoes")({
  loader: async ({ context: { cliente } }) => {
    // Configuração guarda outras chaves também; esta tela lê só as duas dela.
    const [obrigatorias, prioridades, catalogo, membros] = await Promise.all([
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
    ]);
    return { obrigatorias, prioridades, catalogo, membros };
  },
  head: () => ({ meta: [{ title: "Atribuições · Painel da empresa" }] }),
  component: TelaAtribuicoes,
});

interface Contexto {
  readonly cursos: ReadonlyMap<CursoId, CursoComJornada>;
  readonly jornadas: readonly Jornada[];
  readonly membros: NomesDeMembros;
  /** Aviso que fica na página: a linha que o mostraria pode sumir da lista. */
  readonly aoAvisar: (mensagem: string) => void;
}

const cursoDe = (contexto: Contexto, cursoId: CursoId): CursoComJornada => {
  const item = contexto.cursos.get(cursoId);
  if (item === undefined) {
    throw new Error(`O curso ${cursoId} não está no pacote da empresa`);
  }
  return item;
};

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
  sobrescrita,
  contexto,
}: {
  sobrescrita: Sobrescrita;
  contexto: Contexto;
}) {
  const { dado } = sobrescrita;
  const { objeto, detalhe } = (() => {
    switch (dado.chave) {
      case "trilhaObrigatoria":
        return {
          objeto: dado.valor.objeto,
          detalhe: `Prazo ${formatarPrazo(dado.valor.prazoEm)}`,
        };
      case "prioridadeTrilha":
        return {
          objeto: dado.valor.objeto,
          detalhe: `Peso ${dado.valor.prioridade}${sobrescrita.expiraEm === null ? ", sem validade" : `, vale até ${formatarDataLonga(sobrescrita.expiraEm)}`}`,
        };
      default:
        throw new Error(
          `A lista de atribuições trouxe a chave ${dado.chave}, que não é desta tela`,
        );
    }
  })();
  const { titulo, pilar } = (() => {
    if (objeto.tipo === "curso") {
      const { curso, jornada } = cursoDe(contexto, objeto.cursoId);
      return { titulo: curso.titulo, pilar: jornada.pilar };
    }
    const jornada = contexto.jornadas.find(
      (item) => item.id === objeto.jornadaId,
    );
    if (jornada === undefined) {
      throw new Error(`A jornada ${objeto.jornadaId} não está no pacote`);
    }
    return { titulo: `Jornada ${jornada.nome}`, pilar: jornada.pilar };
  })();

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
          {paraQuemVale(sobrescrita.alvo, contexto.membros)} · {detalhe}
        </p>
        <p className="text-sm text-muted-foreground">
          {sobrescrita.textoVisivel === null
            ? "O aluno vê o item sem o motivo."
            : `O aluno lê: “${sobrescrita.textoVisivel}”`}{" "}
          · {autoriaDoPasso(sobrescrita, contexto.membros)}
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
          paraQuem={paraQuemVale(sobrescrita.alvo, contexto.membros)}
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
  const { cliente, empresa } = Route.useRouteContext();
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
        alvo: { camada: "empresa", empresaId: empresa.id },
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
  const { cliente, empresa } = Route.useRouteContext();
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
        alvo: { camada: "empresa", empresaId: empresa.id },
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
  const { obrigatorias, prioridades, catalogo, membros } =
    Route.useLoaderData();
  const [aviso, setAviso] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const contexto: Contexto = {
    cursos: indexarCatalogo(catalogo.jornadas),
    jornadas: catalogo.jornadas.map(({ jornada }) => jornada),
    membros: indexarMembros(membros),
    aoAvisar: setAviso,
  };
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
        {obrigatorias.length === 0 ? (
          <p className="text-muted-foreground">
            Nenhuma trilha obrigatória. Use “Nova obrigatória” para pedir um
            curso com prazo.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {obrigatorias.map((item) => (
              <LinhaSobrescrita
                key={item.id}
                sobrescrita={item}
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
        {prioridades.length === 0 ? (
          <p className="text-muted-foreground">
            Nenhuma prioridade. Use “Nova prioridade” para pôr um curso ou uma
            jornada no topo.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {prioridades.map((item) => (
              <LinhaSobrescrita
                key={item.id}
                sobrescrita={item}
                contexto={contexto}
              />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
