import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Search } from "lucide-react";

import { pilarSchema, type CursoId, type Pilar } from "@mind/contrato";
import { jornadaComEncontros, lerEncontrosDosCursos } from "@/lib/encontros";

import { CartaoCurso } from "../../componentes/curso";
import { EstadoVazio } from "../../componentes/estados";
import { corDoPilar } from "../../componentes/pilar";
import { Button } from "@/componentes/ui/button";
import { Input } from "@/componentes/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/componentes/ui/toggle-group";
import { avancoDoCurso } from "../../lib/catalogo";
import { cn } from "@/lib/utils";
import { EsqueletoCatalogo } from "@/componentes/esqueletos";

export interface BuscaCatalogo {
  busca?: string;
  pilar?: Pilar;
}

export const Route = createFileRoute("/_aluno/catalogo")({
  validateSearch: (search: Record<string, unknown>): BuscaCatalogo => {
    const busca = search["busca"];
    const pilar = pilarSchema.safeParse(search["pilar"]);
    return {
      ...(typeof busca === "string" && busca.length > 0 ? { busca } : {}),
      ...(pilar.success ? { pilar: pilar.data } : {}),
    };
  },
  loader: async ({ context: { cliente } }) => {
    const [catalogo, progresso, ordem, encontros] = await Promise.all([
      cliente.conteudo.catalogo(),
      cliente.progresso.meu(),
      cliente.recomendacao.ordemCatalogo(),
      lerEncontrosDosCursos(cliente),
    ]);
    return {
      catalogo: {
        jornadas: catalogo.jornadas.map((item) =>
          jornadaComEncontros(item, encontros),
        ),
      },
      progresso,
      ordem,
    };
  },
  // A busca e o filtro mudam só a URL; os dados só recarregam quando invalidados.
  staleTime: Number.POSITIVE_INFINITY,
  head: () => ({ meta: [{ title: "Catálogo · Trilhas" }] }),
  pendingComponent: EsqueletoCatalogo,
  component: TelaCatalogo,
});

/** Compara sem acento e sem caixa: "decisao" encontra "Decisão". */
const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

function TelaCatalogo() {
  const { catalogo, progresso, ordem } = Route.useLoaderData();
  // A ordem vem da Recomendação: obrigatórios e prioridades primeiro.
  const posicao = new Map(
    ordem.cursos.map((item, indice) => [item.cursoId, indice]),
  );
  const posicaoDe = (cursoId: CursoId) => {
    const valor = posicao.get(cursoId);
    if (valor === undefined) {
      throw new Error(`O curso ${cursoId} não veio na ordem do catálogo`);
    }
    return valor;
  };
  const { busca, pilar } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  // O campo responde ao teclado na hora; a URL acompanha para o filtro ser compartilhável.
  const [textoBusca, setTextoBusca] = useState(
    busca === undefined ? "" : busca,
  );
  useEffect(() => setTextoBusca(busca === undefined ? "" : busca), [busca]);
  const termo = normalizar(textoBusca.trim());
  const filtrando = termo.length > 0 || pilar !== undefined;
  const limparFiltros = () => {
    setTextoBusca("");
    void navigate({ search: {}, replace: true });
  };

  const jornadas = catalogo.jornadas
    .filter(({ jornada }) => pilar === undefined || jornada.pilar === pilar)
    .map(({ jornada, cursos }) => ({
      jornada,
      cursos: cursos
        .filter(
          (curso) =>
            termo.length === 0 ||
            normalizar(`${curso.titulo} ${curso.subtitulo}`).includes(termo),
        )
        .sort((a, b) => posicaoDe(a.id) - posicaoDe(b.id)),
    }))
    .filter(({ cursos }) => cursos.length > 0)
    .sort((a, b) => {
      const primeiro = (cursos: readonly { id: CursoId }[]) =>
        Math.min(...cursos.map((curso) => posicaoDe(curso.id)));
      return primeiro(a.cursos) - primeiro(b.cursos);
    });
  const total = jornadas.reduce((soma, { cursos }) => soma + cursos.length, 0);

  return (
    <div className="flex flex-col gap-10 pt-4 md:pt-6">
      <header className="flex flex-col gap-2">
        <p className="rotulo">Catálogo</p>
        <h1 className="text-titulo-2 md:text-titulo-1">Um passo de cada vez</h1>
        <p className="leitura text-corpo text-muted-foreground">
          Os cursos que a sua empresa contratou para você, por jornada, com as
          prioridades primeiro.
        </p>
      </header>

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <label htmlFor="busca" className="sr-only">
            Buscar cursos
          </label>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="busca"
            type="search"
            placeholder="Buscar por tema ou título"
            className="pl-13"
            value={textoBusca}
            onChange={(evento) => {
              const valor = evento.target.value;
              setTextoBusca(valor);
              void navigate({
                search: (atual) => {
                  const { busca: _anterior, ...resto } = atual;
                  return valor.length === 0
                    ? resto
                    : { ...resto, busca: valor };
                },
                replace: true,
              });
            }}
          />
        </div>
        <ToggleGroup
          type="single"
          aria-label="Filtrar por jornada"
          value={pilar === undefined ? "todas" : pilar}
          onValueChange={(valor) => {
            const escolhido = pilarSchema.safeParse(valor);
            void navigate({
              search: (atual) => {
                const { pilar: _anterior, ...resto } = atual;
                return escolhido.success
                  ? { ...resto, pilar: escolhido.data }
                  : resto;
              },
              replace: true,
            });
          }}
          variant="outline"
          size="default"
          spacing={2}
          className="flex-wrap"
        >
          {[
            { valor: "todas", rotulo: "Todas", cor: null },
            ...catalogo.jornadas.map(({ jornada }) => ({
              valor: jornada.pilar,
              rotulo: jornada.nome,
              cor: corDoPilar[jornada.pilar].preenchimento,
            })),
          ].map((opcao) => (
            <ToggleGroupItem key={opcao.valor} value={opcao.valor}>
              {opcao.cor === null ? null : (
                <span
                  aria-hidden
                  className={cn("size-2 rounded-redondo", opcao.cor)}
                />
              )}
              {opcao.rotulo}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {total === 1 ? "1 curso encontrado" : `${total} cursos encontrados`}
      </p>

      {jornadas.length === 0 ? (
        <EstadoVazio
          nivel="h2"
          titulo={
            filtrando
              ? "Nenhum curso com esse filtro"
              : "Ainda não há cursos no seu pacote"
          }
          acao={
            filtrando ? (
              <Button variant="outline" onClick={limparFiltros}>
                Limpar filtros
              </Button>
            ) : undefined
          }
        >
          {filtrando
            ? "Tente outra palavra, como “feedback”, “foco” ou “pressão”, ou volte a ver todas as jornadas."
            : "Assim que a sua empresa liberar cursos, eles aparecem aqui."}
        </EstadoVazio>
      ) : (
        jornadas.map(({ jornada, cursos }) => (
          <section
            key={jornada.id}
            aria-labelledby={`jornada-${jornada.id}`}
            className="flex flex-col gap-5"
          >
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div className="flex items-start gap-4">
                <span
                  aria-hidden
                  className={cn(
                    "mt-1 h-12 w-1.5 shrink-0 rounded-pilula",
                    corDoPilar[jornada.pilar].preenchimento,
                  )}
                />
                <div className="flex flex-col gap-1">
                  <h2
                    id={`jornada-${jornada.id}`}
                    className="text-titulo-3 md:text-titulo-2"
                  >
                    {jornada.nome} · {jornada.tema}
                  </h2>
                  <p className="leitura text-muted-foreground">
                    {jornada.descricao}
                  </p>
                </div>
              </div>
              <Link
                to="/jornadas/$jornadaId"
                params={{ jornadaId: jornada.id }}
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-pilula px-4 font-bold hover:bg-cinza-100"
              >
                Ver a jornada
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {cursos.map((curso) => (
                <li key={curso.id} className="flex">
                  <CartaoCurso
                    curso={curso}
                    jornada={jornada}
                    avanco={avancoDoCurso(progresso, curso.id)}
                    className="flex-1"
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
