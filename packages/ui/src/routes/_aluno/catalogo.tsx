import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Search } from "lucide-react";
import { ToggleGroup } from "radix-ui";

import { pilarSchema, type Pilar } from "@mind/contrato";

import { CartaoCurso } from "../../componentes/curso";
import { EstadoVazio } from "../../componentes/estados";
import { corDoPilar } from "../../componentes/pilar";
import { Entrada } from "../../componentes/ui/campo";
import { indexarAvanco } from "../../lib/catalogo";
import { cn } from "../../lib/cn";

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
    const [catalogo, progresso] = await Promise.all([
      cliente.conteudo.catalogo(),
      cliente.progresso.meu(),
    ]);
    return { catalogo, progresso };
  },
  head: () => ({ meta: [{ title: "Catálogo · Trilhas" }] }),
  component: TelaCatalogo,
});

/** Compara sem acento e sem caixa: "decisao" encontra "Decisão". */
const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

function TelaCatalogo() {
  const { catalogo, progresso } = Route.useLoaderData();
  const { sessao } = Route.useRouteContext();
  const { busca, pilar } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const avanco = indexarAvanco(progresso);
  const termo = busca === undefined ? "" : normalizar(busca.trim());

  const jornadas = catalogo.jornadas
    .filter(({ jornada }) => pilar === undefined || jornada.pilar === pilar)
    .map(({ jornada, cursos }) => ({
      jornada,
      cursos: cursos.filter(
        (curso) =>
          termo.length === 0 ||
          normalizar(`${curso.titulo} ${curso.subtitulo}`).includes(termo),
      ),
    }))
    .filter(({ cursos }) => cursos.length > 0);
  const total = jornadas.reduce((soma, { cursos }) => soma + cursos.length, 0);

  return (
    <div className="flex flex-col gap-10 pt-4 md:pt-6">
      <header className="flex flex-col gap-2">
        <p className="rotulo">Catálogo</p>
        <h1 className="text-titulo-2 md:text-titulo-1">
          Três jornadas, um passo de cada vez
        </h1>
        <p className="leitura text-corpo text-cinza-300">
          Os cursos que a {sessao.empresaNome} contratou para você.
        </p>
      </header>

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <label htmlFor="busca" className="sr-only">
            Buscar cursos
          </label>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-cinza-300"
          />
          <Entrada
            id="busca"
            type="search"
            placeholder="Buscar por tema ou título"
            className="pl-13"
            value={busca === undefined ? "" : busca}
            onChange={(evento) => {
              const valor = evento.target.value;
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
        <ToggleGroup.Root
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
          className="flex flex-wrap gap-2"
        >
          {[
            { valor: "todas", rotulo: "Todas", cor: null },
            ...catalogo.jornadas.map(({ jornada }) => ({
              valor: jornada.pilar,
              rotulo: jornada.nome,
              cor: corDoPilar[jornada.pilar].preenchimento,
            })),
          ].map((opcao) => (
            <ToggleGroup.Item
              key={opcao.valor}
              value={opcao.valor}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-pilula border border-cinza-100 bg-light px-5 text-sm font-bold transition-colors hover:border-cinza-200 data-[state=on]:border-dark data-[state=on]:bg-dark data-[state=on]:text-light"
            >
              {opcao.cor === null ? null : (
                <span
                  aria-hidden
                  className={cn("size-2 rounded-redondo", opcao.cor)}
                />
              )}
              {opcao.rotulo}
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {total === 1 ? "1 curso encontrado" : `${total} cursos encontrados`}
      </p>

      {jornadas.length === 0 ? (
        <EstadoVazio titulo="Nenhum curso com esse termo">
          Tente outra palavra, como “feedback”, “foco” ou “pressão”, ou limpe os
          filtros.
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
                    className="text-titulo-3 md:text-[1.75rem]"
                  >
                    {jornada.nome} · {jornada.tema}
                  </h2>
                  <p className="leitura text-cinza-300">{jornada.descricao}</p>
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
                    avanco={avanco.get(curso.id) ?? null}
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
