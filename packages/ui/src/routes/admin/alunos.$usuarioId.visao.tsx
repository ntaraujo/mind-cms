import type { ReactNode } from "react";
import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarDays,
  Eye,
  PlayCircle,
  Sparkles,
  TriangleAlert,
} from "lucide-react";

import {
  descreverOrigemVisivel,
  usuarioIdSchema,
  type Origem,
} from "@mind/contrato";

import { corDoPilar } from "@/componentes/pilar";
import { Card } from "@/componentes/ui/card";
import { juntarAoCatalogo } from "@/lib/catalogo";
import { formatarDiaEHora, formatarPrazo } from "@/lib/formato";
import { rotuloDaCamada } from "@/lib/painel";
import { cn } from "@/lib/utils";
import { chamar } from "@/contrato/erros";
import { resultadoDe } from "@/lib/operacao-tela";
import { TelaErro } from "@/componentes/estados";

/**
 * Ver como aluno: o Início e a ordem do catálogo que a pessoa vê, lidos por
 * projeções do servidor que checam o papel de quem pede e não trocam a
 * sessão. Cada item mostra de onde veio.
 */
export const Route = createFileRoute("/admin/alunos/$usuarioId/visao")({
  params: {
    parse: (params) => {
      const usuarioId = usuarioIdSchema.safeParse(params.usuarioId);
      if (!usuarioId.success) throw notFound();
      return { usuarioId: usuarioId.data };
    },
    stringify: ({ usuarioId }) => ({ usuarioId }),
  },
  loader: async ({ context: { cliente }, params: { usuarioId } }) => {
    const leituraMembros = await chamar(cliente.identidade.membrosDaEmpresa());
    // A falha de qualquer leitura chega à tela como valor, com a causa.
    if (!leituraMembros.ok)
      return { ok: false, erro: leituraMembros.erro } as const;
    const aluno = leituraMembros.valor.find(
      (membro) =>
        membro.usuarioId === usuarioId && membro.papeis.includes("aluno"),
    );
    if (aluno === undefined) throw notFound();
    const leitura = await resultadoDe(async () => {
      const [inicio, ordem, catalogo] = await Promise.all([
        cliente.recomendacao.inicioDoAluno({ usuarioId }),
        cliente.recomendacao.ordemCatalogoDoAluno({ usuarioId }),
        cliente.conteudo.catalogo(),
      ]);
      const continuar =
        inicio.continuar === null
          ? null
          : await cliente.conteudo.curso({ cursoId: inicio.continuar.cursoId });
      return { inicio, ordem, catalogo, continuar };
    });
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    return { ok: true, aluno, ...leitura.valor } as const;
  },
  head: () => ({ meta: [{ title: "Ver como aluno · Painel da empresa" }] }),
  component: TelaVisao,
});

/**
 * A camada de origem que só o painel vê e a explicação que o aluno lê em
 * "Por que estou vendo isso?", montada pela mesma regra da Privacidade.
 */
function CamadaOrigem({ itemId, origem }: { itemId: string; origem: Origem }) {
  const { explicacao } = descreverOrigemVisivel({
    itemId,
    camada: origem.camada,
    textoVisivel: origem.textoVisivel,
  });
  return (
    <div className="flex flex-col gap-1 rounded-quadro bg-amarelo px-4 py-3 text-sm">
      <p className="font-bold">
        Origem: {rotuloDaCamada[origem.camada]} · {origem.definidaPor}
      </p>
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
  origem: Origem;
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
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <Visao {...dados} />;
}

function Visao({
  aluno,
  inicio,
  ordem,
  catalogo,
  continuar,
}: Extract<(typeof Route)["types"]["loaderData"], { ok: true }>) {
  // A Recomendação e o Conteúdo citam cursos, aulas e jornadas pelo id; a
  // tela junta o que veio, sem conferir se os módulos concordam (§2.3).
  const obrigatorios = juntarAoCatalogo(inicio.obrigatorios, catalogo.jornadas);
  const recomendados = juntarAoCatalogo(inicio.recomendados, catalogo.jornadas);
  const itensContinuar =
    inicio.continuar === null || continuar === null
      ? []
      : juntarAoCatalogo([inicio.continuar], catalogo.jornadas).flatMap(
          ({ item, curso, jornada }) =>
            continuar.curso.modulos
              .flatMap((modulo) => modulo.aulas)
              .filter((aula) => aula.id === item.aulaId)
              .map((aula) => ({ item, curso, jornada, aula })),
        );
  const itensEvento =
    inicio.proximoEvento === null
      ? []
      : [inicio.proximoEvento].flatMap((proximo) =>
          catalogo.jornadas
            .filter(({ jornada }) => jornada.id === proximo.evento.jornadaId)
            .map(({ jornada }) => ({ proximo, pilar: jornada.pilar })),
        );
  const ordemComOrigem = juntarAoCatalogo(
    ordem.faixas
      .flat()
      .flatMap((cursoId) =>
        ordem.origens.filter((origem) => origem.cursoId === cursoId),
      ),
    catalogo.jornadas,
  );
  const vazio =
    obrigatorios.length === 0 &&
    itensContinuar.length === 0 &&
    itensEvento.length === 0 &&
    recomendados.length === 0;

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <CabecalhoPainel
        acima={
          <Link
            to="/admin/alunos/$usuarioId"
            params={{ usuarioId: aluno.usuarioId }}
            className="-ml-1 inline-flex min-h-11 w-fit items-center gap-2 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft aria-hidden className="size-4" />
            {aluno.nome}
          </Link>
        }
        titulo={`O Início de ${aluno.nome}`}
        descricao="Os itens disponíveis para administração, na mesma ordem. A faixa amarela mostra de onde cada item veio, e só você a vê."
      />

      {vazio ? (
        <Card className="p-6 md:p-8">
          <p className="font-bold">O Início desta pessoa está vazio agora.</p>
        </Card>
      ) : (
        <ol className="flex flex-col gap-4">
          {obrigatorios.map(({ item, curso, jornada }) => {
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
          {itensContinuar.map(({ item, curso, jornada, aula }) => (
            <Item
              key={`continuar-${item.aulaId}`}
              Icone={PlayCircle}
              rotulo="Continuar de onde parou"
              titulo={aula.titulo}
              detalhe={curso.titulo}
              pilar={jornada.pilar}
              itemId={`continuar:${item.aulaId}`}
              origem={item.origem}
            />
          ))}
          {itensEvento.map(({ proximo, pilar }) => (
            <Item
              key={`evento-${proximo.evento.id}`}
              Icone={CalendarDays}
              rotulo="Próximo encontro"
              titulo={proximo.evento.titulo}
              detalhe={`${formatarDiaEHora(proximo.evento.inicio)} · ${proximo.evento.local}`}
              pilar={pilar}
              itemId={`evento:${proximo.evento.id}`}
              origem={proximo.origem}
            />
          ))}
          {recomendados.map(({ item, curso, jornada }) => {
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
          {ordemComOrigem.map(({ item, curso, jornada }, indice) => {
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
                  {rotuloDaCamada[item.origem.camada]} ·{" "}
                  {item.origem.definidaPor}
                </span>
              </li>
            );
          })}
        </ol>
      </Card>
    </div>
  );
}
