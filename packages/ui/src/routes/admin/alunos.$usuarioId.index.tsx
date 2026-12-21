import { useState, type FormEvent } from "react";
import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import {
  Link,
  createFileRoute,
  notFound,
  useRouter,
} from "@tanstack/react-router";
import { ArrowLeft, Eye } from "lucide-react";

import {
  usuarioIdSchema,
  type ConfiguracaoResolvida,
  type CursoId,
  type PassoConfiguracao,
} from "@mind/contrato";

import { BarraProgresso, corDoPilar } from "@/componentes/pilar";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/componentes/ui/select";
import { Textarea } from "@/componentes/ui/textarea";
import { chamar } from "@/contrato/erros";
import { indexarCatalogo, type CursoComJornada } from "@/lib/catalogo";
import {
  formatarDataCurta,
  formatarDataLonga,
  formatarPrazo,
  plural,
} from "@/lib/formato";
import {
  autoriaDoPasso,
  indexarMembros,
  rotuloDaCamada,
  textoOuNulo,
  type NomesDeMembros,
} from "@/lib/painel";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/alunos/$usuarioId/")({
  params: {
    parse: ({ usuarioId }) => ({ usuarioId: usuarioIdSchema.parse(usuarioId) }),
    stringify: ({ usuarioId }) => ({ usuarioId }),
  },
  loader: async ({ context: { cliente }, params: { usuarioId } }) => {
    const membros = await cliente.identidade.membrosDaEmpresa();
    const aluno = membros.find(
      (membro) =>
        membro.usuarioId === usuarioId && membro.papeis.includes("aluno"),
    );
    if (aluno === undefined) throw notFound();
    const [progresso, catalogo, obrigatorias, prioridades] = await Promise.all([
      cliente.progresso.doAluno({ usuarioId }),
      cliente.conteudo.catalogo(),
      cliente.configuracao.cadeia({ chave: "trilhaObrigatoria", usuarioId }),
      cliente.configuracao.cadeia({ chave: "prioridadeTrilha", usuarioId }),
    ]);
    return { aluno, membros, progresso, catalogo, obrigatorias, prioridades };
  },
  head: () => ({ meta: [{ title: "Aluno · Painel da empresa" }] }),
  component: TelaAluno,
});

const cursoDoCatalogo = (
  catalogo: ReadonlyMap<CursoId, CursoComJornada>,
  cursoId: CursoId,
): CursoComJornada => {
  const item = catalogo.get(cursoId);
  if (item === undefined) {
    throw new Error(`O curso ${cursoId} não está no pacote da empresa`);
  }
  return item;
};

/** O que um passo de obrigatória ou prioridade pede, em palavras. */
const descreverDado = (
  passo: PassoConfiguracao,
  catalogo: ReadonlyMap<CursoId, CursoComJornada>,
  jornadas: ReadonlyMap<string, string>,
): string => {
  const { dado } = passo;
  switch (dado.chave) {
    case "trilhaObrigatoria":
      return `${cursoDoCatalogo(catalogo, dado.valor.objeto.cursoId).curso.titulo}, ${formatarPrazo(dado.valor.prazoEm)}`;
    case "prioridadeTrilha": {
      const { objeto } = dado.valor;
      if (objeto.tipo === "curso") {
        return `${cursoDoCatalogo(catalogo, objeto.cursoId).curso.titulo} primeiro (peso ${dado.valor.prioridade})`;
      }
      const nome = jornadas.get(objeto.jornadaId);
      if (nome === undefined) {
        throw new Error(`A jornada ${objeto.jornadaId} não está no pacote`);
      }
      return `Jornada ${nome} primeiro (peso ${dado.valor.prioridade})`;
    }
    default:
      throw new Error(
        `A cadeia pedida para obrigatórias e prioridades trouxe a chave ${dado.chave}`,
      );
  }
};

/** Chave estável de um passo: a sobrescrita tem id; o padrão do produto, não. */
const chaveDoPasso = (passo: PassoConfiguracao, indice: number): string =>
  "id" in passo ? passo.id : `padrao-${indice}`;

function CadeiaEfetiva({
  titulo,
  vazio,
  cadeias,
  catalogo,
  jornadas,
  membros,
}: {
  titulo: string;
  vazio: string;
  cadeias: readonly ConfiguracaoResolvida[];
  catalogo: ReadonlyMap<CursoId, CursoComJornada>;
  jornadas: ReadonlyMap<string, string>;
  membros: NomesDeMembros;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-bold">{titulo}</h3>
      {cadeias.length === 0 ? (
        <p className="text-sm text-muted-foreground">{vazio}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {cadeias.map(({ vencedora, cadeia }, indiceCadeia) => (
            <li
              key={chaveDoPasso(vencedora, indiceCadeia)}
              className="flex flex-col gap-2 rounded-quadro bg-background p-4"
            >
              <p className="font-bold">
                {descreverDado(vencedora, catalogo, jornadas)}
              </p>
              <p className="text-sm text-muted-foreground">
                {vencedora.textoVisivel === null
                  ? "O aluno vê o item sem o motivo."
                  : `O aluno lê: “${vencedora.textoVisivel}”`}
              </p>
              <ol
                aria-label="Camadas que levaram a este valor"
                className="flex flex-col gap-1 border-l-2 border-border pl-3 text-sm"
              >
                {cadeia.map((passo, indice) => {
                  const vale = passo === vencedora;
                  return (
                    <li
                      key={chaveDoPasso(passo, indice)}
                      className={cn(
                        vale ? "font-bold" : "text-muted-foreground",
                      )}
                    >
                      {rotuloDaCamada[passo.alvo.camada]} ·{" "}
                      {autoriaDoPasso(passo, membros)}
                      {vale ? " · vale esta" : null}
                    </li>
                  );
                })}
              </ol>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AtribuirObrigatoria({
  nomeAluno,
  cursos,
}: {
  nomeAluno: string;
  cursos: readonly CursoComJornada[];
}) {
  const { cliente, empresa } = Route.useRouteContext();
  const { usuarioId } = Route.useParams();
  const router = useRouter();
  const [cursoId, setCursoId] = useState("");
  const [prazo, setPrazo] = useState("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    const escolhido = cursos.find((item) => item.curso.id === cursoId);
    if (escolhido === undefined) {
      setErro("Escolha o curso.");
      return;
    }
    setEnviando(true);
    setErro(null);
    setFeito(null);
    const resultado = await chamar(
      cliente.configuracao.gravarSobrescrita({
        alvo: { camada: "aluno", empresaId: empresa.id, alunoId: usuarioId },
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
      setErro(`Não conseguimos atribuir: ${resultado.mensagem}`);
      return;
    }
    setFeito(
      `${escolhido.curso.titulo} agora é obrigatório para ${nomeAluno} até ${formatarDataLonga(prazo)}.`,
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
      <h3 className="text-base font-bold">Atribuir trilha obrigatória</h3>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="curso-obrigatorio">Curso</Label>
          <Select value={cursoId} onValueChange={setCursoId} required>
            <SelectTrigger id="curso-obrigatorio">
              <SelectValue placeholder="Escolha um curso do pacote" />
            </SelectTrigger>
            <SelectContent>
              {cursos.map(({ curso, jornada }) => (
                <SelectItem key={curso.id} value={curso.id}>
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 shrink-0 rounded-redondo",
                      corDoPilar[jornada.pilar].preenchimento,
                    )}
                  />
                  {curso.titulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="prazo-obrigatorio">Prazo</Label>
          <Input
            id="prazo-obrigatorio"
            type="date"
            value={prazo}
            onChange={(evento) => setPrazo(evento.target.value)}
            required
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="texto-obrigatorio">
          Motivo que o aluno lê (opcional)
        </Label>
        <Textarea
          id="texto-obrigatorio"
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
          placeholder="Em branco, o curso aparece como obrigatório sem dizer por quê."
        />
      </div>
      {erro === null ? null : (
        <p
          role="alert"
          className="rounded-quadro bg-amarelo px-4 py-3 font-bold"
        >
          {erro}
        </p>
      )}
      {feito === null ? null : (
        <p
          role="status"
          className="rounded-quadro bg-check-16 px-4 py-3 font-bold"
        >
          {feito}
        </p>
      )}
      <Button type="submit" className="w-fit" disabled={enviando}>
        {enviando ? "Atribuindo…" : "Atribuir"}
      </Button>
    </form>
  );
}

function TelaAluno() {
  const { aluno, membros, progresso, catalogo, obrigatorias, prioridades } =
    Route.useLoaderData();
  const porCurso = indexarCatalogo(catalogo.jornadas);
  const jornadas = new Map<string, string>(
    catalogo.jornadas.map(({ jornada }) => [jornada.id, jornada.nome]),
  );
  const nomes = indexarMembros(membros);

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <CabecalhoPainel
        acima={
          <Link
            to="/admin/alunos"
            className="-ml-1 inline-flex min-h-11 w-fit items-center gap-2 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft aria-hidden className="size-4" />
            Alunos
          </Link>
        }
        titulo={aluno.nome}
        descricao={
          aluno.cargo === null ? aluno.email : `${aluno.cargo} · ${aluno.email}`
        }
        acoes={
          <Button
            asChild
            variant="outline"
            size="sm"
            className="max-sm:w-11 max-sm:px-0"
          >
            <Link
              to="/admin/alunos/$usuarioId/visao"
              params={{ usuarioId: aluno.usuarioId }}
              title="Ver como aluno"
            >
              <Eye aria-hidden />
              <span className="sr-only sm:not-sr-only">Ver como aluno</span>
            </Link>
          </Button>
        }
      />

      <Card className="gap-2 p-6 md:p-8">
        <h2 className="text-titulo-3">Progresso</h2>
        {progresso.cursos.length === 0 ? (
          <p className="pt-2 font-bold">
            {aluno.nome} ainda não se matriculou em nenhum curso.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {progresso.cursos.map((item) => {
              const { curso, jornada } = cursoDoCatalogo(
                porCurso,
                item.cursoId,
              );
              return (
                <li
                  key={item.cursoId}
                  className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_200px_auto] md:items-center md:gap-6"
                >
                  <div className="min-w-0">
                    <p className="font-bold">{curso.titulo}</p>
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <span
                        aria-hidden
                        className={cn(
                          "size-2 shrink-0 rounded-redondo",
                          corDoPilar[jornada.pilar].preenchimento,
                        )}
                      />
                      Matrícula em {formatarDataCurta(item.matriculadoEm)}
                      {item.ultimaAtividadeEm === null
                        ? " · sem atividade"
                        : ` · ativo em ${formatarDataCurta(item.ultimaAtividadeEm)}`}
                    </p>
                  </div>
                  <BarraProgresso
                    fracao={item.aulasConcluidas / item.totalAulas}
                    pilar={jornada.pilar}
                    rotulo={`${item.aulasConcluidas} de ${item.totalAulas} aulas de ${curso.titulo}`}
                  />
                  <p className="text-sm font-bold">
                    {item.aulasConcluidas} de{" "}
                    {plural(item.totalAulas, "aula", "aulas")}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="gap-6 p-6 md:p-8">
        <div className="flex flex-col gap-2">
          <h2 className="text-titulo-3">
            Atribuições que valem para esta pessoa
          </h2>
          <p className="leitura text-sm text-muted-foreground">
            O que vale vem da camada mais específica. Uma atribuição só para
            esta pessoa vence a da empresa inteira para o mesmo curso.
          </p>
        </div>
        <CadeiaEfetiva
          titulo="Trilhas obrigatórias"
          vazio="Nenhuma trilha obrigatória."
          cadeias={obrigatorias}
          catalogo={porCurso}
          jornadas={jornadas}
          membros={nomes}
        />
        <CadeiaEfetiva
          titulo="Prioridades"
          vazio="Nenhuma prioridade valendo."
          cadeias={prioridades}
          catalogo={porCurso}
          jornadas={jornadas}
          membros={nomes}
        />
        <AtribuirObrigatoria
          nomeAluno={aluno.nome}
          cursos={[...porCurso.values()]}
        />
      </Card>
    </div>
  );
}
