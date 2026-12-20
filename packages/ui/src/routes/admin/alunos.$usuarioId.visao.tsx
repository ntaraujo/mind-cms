import type { ReactNode } from "react";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarDays,
  Eye,
  NotebookPen,
  PlayCircle,
  Sparkles,
  TriangleAlert,
} from "lucide-react";

import {
  descreverOrigemVisivel,
  usuarioIdSchema,
  type CursoId,
  type OrigemRecomendacao,
} from "@mind/contrato";

import { corDoPilar } from "@/componentes/pilar";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { indexarCatalogo, type CursoComJornada } from "@/lib/catalogo";
import { formatarDiaEHora, formatarPrazo } from "@/lib/formato";
import { rotuloDaCamada } from "@/lib/painel";
import { cn } from "@/lib/utils";

/**
 * Ver como aluno: o Início e a ordem do catálogo que a pessoa vê, lidos por
 * projeções do servidor que checam o papel de quem pede e não trocam a
 * sessão. Cada item mostra de onde veio.
 */
export const Route = createFileRoute("/admin/alunos/$usuarioId/visao")({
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
    const [inicio, ordem, catalogo] = await Promise.all([
      cliente.recomendacao.inicioDoAluno({ usuarioId }),
      cliente.recomendacao.ordemCatalogoDoAluno({ usuarioId }),
      cliente.conteudo.catalogo(),
    ]);
    const continuar =
      inicio.continuar === null
        ? null
        : await cliente.conteudo.curso({ cursoId: inicio.continuar.cursoId });
    return { aluno, inicio, ordem, catalogo, continuar };
  },
  head: () => ({ meta: [{ title: "Ver como aluno · Painel da empresa" }] }),
  component: TelaVisao,
});

const cursoDe = (
  catalogo: ReadonlyMap<CursoId, CursoComJornada>,
  cursoId: CursoId,
): CursoComJornada => {
  const item = catalogo.get(cursoId);
  if (item === undefined) {
    throw new Error(`O curso ${cursoId} não está no pacote da empresa`);
  }
  return item;
};

const rotuloOrigem = (origem: OrigemRecomendacao) =>
  "tipo" in origem
    ? "Configuração"
    : `${rotuloDaCamada[origem.camada]} · ${origem.definidaPor}`;

/**
 * A camada de origem que só o painel vê e a explicação que o aluno lê em
 * "Por que estou vendo isso?", montada pela mesma regra da Privacidade.
 */
function CamadaOrigem({
  itemId,
  origem,
}: {
  itemId: string;
  origem: OrigemRecomendacao;
}) {
  const explicacao =
    "tipo" in origem
      ? origem.textoVisivel === null
        ? "Configuração"
        : `Configuração: ${origem.textoVisivel}`
      : descreverOrigemVisivel({
          itemId,
          camada: origem.camada,
          textoVisivel: origem.textoVisivel,
        }).explicacao;
  return (
    <div className="flex flex-col gap-1 rounded-quadro bg-amarelo px-4 py-3 text-sm">
      <p className="font-bold">Origem: {rotuloOrigem(origem)}</p>
      <p>Em “Por que estou vendo isso?”, a pessoa lê: “{explicacao}”</p>
    </div>
  );
}

function Item({
  Icone,
  rotulo,
  titulo,
  detalhe,
  pilar,
  itemId,
  origem,
}: {
  Icone: typeof Eye;
  rotulo: string;
  titulo: string;
  detalhe: ReactNode;
  pilar: keyof typeof corDoPilar;
  /** O mesmo id que o botão "Por que estou vendo isso?" do aluno envia. */
  itemId: string;
  origem: OrigemRecomendacao;
}) {
  return (
    <li>
      <Card className="gap-3 p-5 md:p-6">
        <p className="flex items-center gap-2 text-sm font-bold text-muted-foreground">
          <span
            aria-hidden
            className={cn(
              "grid size-8 place-items-center rounded-redondo",
              corDoPilar[pilar].tom16,
            )}
          >
            <Icone className="size-4" />
          </span>
          {rotulo}
        </p>
        <p className="text-titulo-3">{titulo}</p>
        <div className="text-muted-foreground">{detalhe}</div>
        <CamadaOrigem itemId={itemId} origem={origem} />
      </Card>
    </li>
  );
}

function TelaVisao() {
  const { aluno, inicio, ordem, catalogo, continuar } = Route.useLoaderData();
  const porCurso = indexarCatalogo(catalogo.jornadas);
  const aulaContinuar = (() => {
    if (inicio.continuar === null || continuar === null) return null;
    const { aulaId } = inicio.continuar;
    const aula = continuar.curso.modulos
      .flatMap((modulo) => modulo.aulas)
      .find((item) => item.id === aulaId);
    if (aula === undefined) {
      throw new Error(`A aula ${aulaId} de continuar não está no curso dela`);
    }
    return aula;
  })();
  const pilarDoEvento = (() => {
    if (inicio.proximoEvento === null) return null;
    const { jornadaId } = inicio.proximoEvento.evento;
    const item = catalogo.jornadas.find(
      ({ jornada }) => jornada.id === jornadaId,
    );
    if (item === undefined) {
      throw new Error(`A jornada ${jornadaId} do encontro não está no pacote`);
    }
    return item.jornada.pilar;
  })();
  const vazio =
    inicio.obrigatorios.length === 0 &&
    inicio.continuar === null &&
    inicio.proximoEvento === null &&
    inicio.lembreteReflexao === null &&
    inicio.recomendados.length === 0;

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <div>
        <Button variant="ghost" asChild className="-ml-3">
          <Link
            to="/admin/alunos/$usuarioId"
            params={{ usuarioId: aluno.usuarioId }}
          >
            <ArrowLeft aria-hidden />
            {aluno.nome}
          </Link>
        </Button>
      </div>
      <header className="flex flex-col gap-3">
        <p className="rotulo">Ver como aluno</p>
        <h1 className="text-titulo-2">O Início de {aluno.nome}</h1>
        <p className="leitura text-muted-foreground">
          É o que a pessoa vê agora, na mesma ordem. A faixa amarela é só sua:
          mostra de onde cada item veio e o que ela lê sobre ele. Nada aqui muda
          a conta dela.
        </p>
      </header>

      {vazio ? (
        <Card className="p-6 md:p-8">
          <p className="font-bold">O Início desta pessoa está vazio agora.</p>
        </Card>
      ) : (
        <ol className="flex flex-col gap-4">
          {inicio.obrigatorios.map((item) => {
            const { curso, jornada } = cursoDe(porCurso, item.cursoId);
            return (
              <Item
                key={`obrigatorio-${item.cursoId}`}
                Icone={TriangleAlert}
                rotulo="Obrigatório"
                titulo={curso.titulo}
                detalhe={`Prazo ${formatarPrazo(item.prazo)}`}
                pilar={jornada.pilar}
                itemId={`obrigatorio:${item.cursoId}`}
                origem={item.origem}
              />
            );
          })}
          {inicio.continuar === null || aulaContinuar === null ? null : (
            <Item
              Icone={PlayCircle}
              rotulo="Continuar de onde parou"
              titulo={aulaContinuar.titulo}
              detalhe={cursoDe(porCurso, inicio.continuar.cursoId).curso.titulo}
              pilar={cursoDe(porCurso, inicio.continuar.cursoId).jornada.pilar}
              itemId={`continuar:${inicio.continuar.aulaId}`}
              origem={inicio.continuar.origem}
            />
          )}
          {inicio.proximoEvento === null || pilarDoEvento === null ? null : (
            <Item
              Icone={CalendarDays}
              rotulo="Próximo encontro"
              titulo={inicio.proximoEvento.evento.titulo}
              detalhe={`${formatarDiaEHora(inicio.proximoEvento.evento.inicio)} · ${inicio.proximoEvento.evento.local}`}
              pilar={pilarDoEvento}
              itemId={`evento:${inicio.proximoEvento.evento.id}`}
              origem={inicio.proximoEvento.origem}
            />
          )}
          {inicio.lembreteReflexao === null ? null : (
            <Item
              Icone={NotebookPen}
              rotulo="Conseguiu aplicar?"
              titulo={inicio.lembreteReflexao.acao}
              detalhe={
                cursoDe(porCurso, inicio.lembreteReflexao.cursoId).curso.titulo
              }
              pilar={
                cursoDe(porCurso, inicio.lembreteReflexao.cursoId).jornada.pilar
              }
              itemId={`lembrete:${inicio.lembreteReflexao.aulaId}`}
              origem={inicio.lembreteReflexao.origem}
            />
          )}
          {inicio.recomendados.map((item) => {
            const { curso, jornada } = cursoDe(porCurso, item.cursoId);
            return (
              <Item
                key={`recomendado-${item.cursoId}`}
                Icone={Sparkles}
                rotulo="Recomendado"
                titulo={curso.titulo}
                detalhe={item.motivo}
                pilar={jornada.pilar}
                itemId={`recomendado:${item.cursoId}`}
                origem={item.origem}
              />
            );
          })}
        </ol>
      )}

      <Card className="gap-4 p-6 md:p-8">
        <div className="flex flex-col gap-2">
          <h2 className="text-titulo-3">Ordem do catálogo</h2>
          <p className="leitura text-sm text-muted-foreground">
            A ordem em que os cursos aparecem no catálogo desta pessoa, do
            primeiro ao último, com a origem da posição.
          </p>
        </div>
        <ol className="divide-y divide-border">
          {ordem.cursos.map((item, indice) => {
            const { curso, jornada } = cursoDe(porCurso, item.cursoId);
            return (
              <li
                key={item.cursoId}
                className="grid gap-1 py-3 md:grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)] md:items-baseline md:gap-4"
              >
                <span className="font-black">{indice + 1}</span>
                <span className="flex items-center gap-2 font-bold">
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 shrink-0 rounded-redondo",
                      corDoPilar[jornada.pilar].preenchimento,
                    )}
                  />
                  {curso.titulo}
                </span>
                <span className="text-sm text-muted-foreground">
                  {rotuloOrigem(item.origem)}
                </span>
              </li>
            );
          })}
        </ol>
      </Card>
    </div>
  );
}
