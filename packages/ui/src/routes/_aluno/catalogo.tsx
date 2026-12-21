import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Search } from "lucide-react";
import { Data, Effect } from "effect";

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
import { useFiltroPrivacidade } from "@/privacidade/filtro";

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

/** A busca por significado não chegou ao fim; a causa é a original. */
class BuscaNaoConcluida extends Data.TaggedError("BuscaNaoConcluida")<{
  readonly cause: unknown;
}> {}

function TelaCatalogo() {
  const { cliente, sessao } = Route.useRouteContext();
  const navigate = useNavigate({ from: Route.fullPath });
  const [identidade, setIdentidade] = useState({
    cliente,
    empresaId: sessao.empresaId,
    usuarioId: sessao.usuarioId,
  });
  const mudou =
    identidade.cliente !== cliente ||
    identidade.empresaId !== sessao.empresaId ||
    identidade.usuarioId !== sessao.usuarioId;
  useEffect(() => {
    if (!mudou) return;
    let ativa = true;
    void navigate({ search: {}, replace: true }).then(() => {
      if (ativa)
        setIdentidade({
          cliente,
          empresaId: sessao.empresaId,
          usuarioId: sessao.usuarioId,
        });
    });
    return () => {
      ativa = false;
    };
  }, [mudou, cliente, sessao.empresaId, sessao.usuarioId, navigate]);
  if (mudou) return null;
  return <CatalogoDaSessao />;
}

function CatalogoDaSessao() {
  const { catalogo, progresso, ordem } = Route.useLoaderData();
  const { cliente, sessao } = Route.useRouteContext();
  const { estado: filtro, proteger, tentarDeNovo } = useFiltroPrivacidade();
  const tentativa = useRef(0);
  const [resultado, setResultado] = useState<
    | { fase: "livre" }
    | { fase: "carregando" }
    | { fase: "falhou"; causa: string }
    | {
        fase: "concluida";
        resposta: Awaited<ReturnType<typeof cliente.tutor.buscarCursos>>;
      }
  >({ fase: "livre" });
  useEffect(() => {
    return () => {
      tentativa.current += 1;
    };
  }, [sessao.empresaId, sessao.usuarioId, cliente]);
  // A ordem vem da Recomendação: obrigatórios e prioridades primeiro.
  const posicao = new Map(
    ordem.faixas.flat().map((cursoId, indice) => [cursoId, indice]),
  );
  const faixas = new Map(
    ordem.faixas.flatMap((cursos, indice) =>
      cursos.map((cursoId) => [cursoId, indice] as const),
    ),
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
  const [textoBusca, setTextoBusca] = useState(
    busca === undefined ? "" : busca,
  );
  useEffect(() => {
    tentativa.current += 1;
    setTextoBusca(busca === undefined ? "" : busca);
    setResultado({ fase: "livre" });
  }, [busca]);
  const filtrando = resultado.fase === "concluida" || pilar !== undefined;
  const limparFiltros = () => {
    tentativa.current += 1;
    setResultado({ fase: "livre" });
    setTextoBusca("");
    void navigate({ search: {}, replace: true });
  };

  const buscar = async (evento: FormEvent) => {
    evento.preventDefault();
    const consulta = textoBusca.trim();
    if (consulta.length === 0 || filtro.fase !== "pronto") return;
    const atual = ++tentativa.current;
    setResultado({ fase: "carregando" });
    await Effect.runPromise(
      Effect.tryPromise({
        try: async () => {
          const protegido = (await proteger(consulta)).texto;
          if (tentativa.current !== atual) return;
          setTextoBusca(protegido);
          const resposta = await cliente.tutor.buscarCursos({
            consulta: protegido,
          });
          if (tentativa.current !== atual) return;
          setResultado({ fase: "concluida", resposta });
        },
        catch: (causa) => new BuscaNaoConcluida({ cause: causa }),
      }).pipe(
        Effect.catch((falha) =>
          Effect.sync(() => {
            if (tentativa.current !== atual) return;
            setResultado({
              fase: "falhou",
              causa:
                falha.cause instanceof Error
                  ? falha.cause.message
                  : String(falha.cause),
            });
          }),
        ),
      ),
    );
  };

  const relevancia =
    resultado.fase === "concluida"
      ? new Map(
          resultado.resposta.cursoIds.map((cursoId, indice) => [
            cursoId,
            indice,
          ]),
        )
      : null;
  const comparar = (a: CursoId, b: CursoId) => {
    if (relevancia === null) return posicaoDe(a) - posicaoDe(b);
    const faixaA = faixas.get(a);
    const faixaB = faixas.get(b);
    const relevanciaA = relevancia.get(a);
    const relevanciaB = relevancia.get(b);
    if (
      faixaA === undefined ||
      faixaB === undefined ||
      relevanciaA === undefined ||
      relevanciaB === undefined
    )
      throw new Error("Curso ausente da ordem do catálogo ou da busca");
    return faixaA - faixaB || relevanciaA - relevanciaB;
  };

  const cursosOrdenados = catalogo.jornadas
    .filter(({ jornada }) => pilar === undefined || jornada.pilar === pilar)
    .flatMap(({ jornada, cursos }) =>
      cursos
        .filter(
          (curso) =>
            resultado.fase !== "concluida" ||
            resultado.resposta.cursoIds.includes(curso.id),
        )
        .map((curso) => ({ jornada, curso })),
    )
    .sort((a, b) => comparar(a.curso.id, b.curso.id));
  const trechos = cursosOrdenados.reduce<
    {
      chave: CursoId;
      jornada: (typeof cursosOrdenados)[number]["jornada"];
      cursos: (typeof cursosOrdenados)[number]["curso"][];
    }[]
  >((lista, { jornada, curso }) => {
    const ultimo = lista.at(-1);
    if (ultimo !== undefined && ultimo.jornada.id === jornada.id)
      ultimo.cursos.push(curso);
    else lista.push({ chave: curso.id, jornada, cursos: [curso] });
    return lista;
  }, []);
  const total = cursosOrdenados.length;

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
        <form
          onSubmit={(evento) => void buscar(evento)}
          className="flex w-full gap-2 md:max-w-lg"
        >
          <div className="relative flex-1">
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
                tentativa.current += 1;
                setResultado({ fase: "livre" });
                setTextoBusca(valor);
              }}
            />
          </div>
          <Button
            type="submit"
            disabled={
              filtro.fase !== "pronto" || textoBusca.trim().length === 0
            }
          >
            Buscar
          </Button>
        </form>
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

      {busca !== undefined &&
      textoBusca.trim().length > 0 &&
      resultado.fase === "livre" ? (
        <p role="status" className="text-muted-foreground">
          Selecione Buscar para aplicar o texto do campo. Os resultados atuais
          mostram o catálogo sem essa busca.
        </p>
      ) : null}

      {filtro.fase === "falhou" ? (
        <div role="alert" className="flex flex-col gap-2">
          <p>O filtro de dados pessoais falhou: {filtro.motivo}</p>
          <div>
            <Button variant="outline" onClick={tentarDeNovo}>
              Tentar carregar o filtro novamente
            </Button>
          </div>
        </div>
      ) : filtro.fase !== "pronto" ? (
        <p role="status">
          Preparando o filtro de dados pessoais neste aparelho.
        </p>
      ) : null}

      {resultado.fase === "carregando" ? (
        <p role="status">Protegendo e buscando cursos.</p>
      ) : resultado.fase === "falhou" ? (
        <div role="alert">
          <p>Não foi possível buscar cursos: {resultado.causa}</p>
        </div>
      ) : (
        <>
          <p className="sr-only" role="status" aria-live="polite">
            {total === 1 ? "1 curso encontrado" : `${total} cursos encontrados`}
          </p>

          {resultado.fase === "concluida" &&
          resultado.resposta.cobertura.aulasComTrechosVisiveis <
            resultado.resposta.cobertura.aulasAutorizadas ? (
            <p role="status" className="text-muted-foreground">
              A busca considera trechos disponíveis de{" "}
              {resultado.resposta.cobertura.aulasComTrechosVisiveis} das{" "}
              {resultado.resposta.cobertura.aulasAutorizadas} aulas autorizadas.
            </p>
          ) : null}

          {trechos.length === 0 ? (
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
            trechos.map(({ chave, jornada, cursos }) => (
              <section
                key={chave}
                aria-label={jornada.nome}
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
                      <h2 className="text-titulo-3 md:text-titulo-2">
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
        </>
      )}
    </div>
  );
}
