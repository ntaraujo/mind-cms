import { useState, type FormEvent, type ReactNode } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Building2,
  LoaderCircle,
  MessagesSquare,
  Plus,
  Search,
} from "lucide-react";

import type { Empresa, Jornada, PacoteContratado } from "@mind/contrato";

import { CabecalhoPainel, Definicao } from "@/componentes/cabecalho-painel";
import { EstadoVazio } from "@/componentes/estados";
import { corDoPilar } from "@/componentes/pilar";
import { Campo } from "@/componentes/plataforma/campo";
import {
  AvisoFalha,
  FalhaDaTela,
  RotuloSecao,
} from "@/componentes/plataforma/estados";
import {
  EditorPacote,
  MarcasDoPacote,
  lerPacote,
  limparPacote,
  ordenarJornadas,
  resumoDoPacote,
  type CatalogoPacote,
} from "@/componentes/plataforma/pacote-empresa";
import {
  CampoRetencao,
  diasValidos,
} from "@/componentes/plataforma/retencao-empresa";
import { Button } from "@/componentes/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/componentes/ui/dialog";
import { Input } from "@/componentes/ui/input";
import { Skeleton } from "@/componentes/ui/skeleton";
import { executar, motivoDaFalha } from "@/lib/chamada";
import { plural } from "@/lib/formato";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/plataforma/empresas/")({
  loader: async ({ context: { cliente } }) => {
    const [empresas, jornadas, cursos] = await Promise.all([
      executar((signal) => cliente.empresas.listar(undefined, { signal })),
      executar((signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
      executar((signal) =>
        cliente.conteudoGestao.listarCursos(undefined, { signal }),
      ),
    ]);
    if (!empresas.ok) return empresas;
    if (!jornadas.ok) return jornadas;
    if (!cursos.ok) return cursos;
    return {
      ok: true as const,
      valor: {
        empresas: empresas.valor,
        catalogo: {
          jornadas: ordenarJornadas(jornadas.valor),
          cursos: cursos.valor,
        },
      },
    };
  },
  pendingComponent: EsqueletoEmpresas,
  head: () => ({ meta: [{ title: "Empresas · Plataforma" }] }),
  component: TelaEmpresas,
});

function TelaEmpresas() {
  const leitura = Route.useLoaderData();
  if (!leitura.ok)
    return <FalhaDaTela titulo="as empresas clientes" falha={leitura} />;
  return (
    <Empresas
      empresas={leitura.valor.empresas}
      catalogo={leitura.valor.catalogo}
    />
  );
}

function Empresas({
  empresas,
  catalogo,
}: {
  empresas: readonly Empresa[];
  catalogo: CatalogoPacote;
}) {
  const [busca, setBusca] = useState("");
  const [jornadaFiltro, setJornadaFiltro] = useState<Jornada["id"] | null>(
    null,
  );
  const [criando, setCriando] = useState(false);

  const lidas = [...empresas]
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .map((empresa) => ({
      empresa,
      leitura: lerPacote(empresa.pacote, catalogo),
    }));
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const visiveis = lidas.filter(({ empresa, leitura }) => {
    if (
      jornadaFiltro !== null &&
      !leitura.porJornada.some(
        (item) => item.jornada.id === jornadaFiltro && item.modo !== "fora",
      )
    )
      return false;
    return (
      termo === "" || empresa.nome.toLocaleLowerCase("pt-BR").includes(termo)
    );
  });
  const filtrando = termo !== "" || jornadaFiltro !== null;
  const jornadaFiltrada = catalogo.jornadas.find(
    (jornada) => jornada.id === jornadaFiltro,
  );

  const botaoNova = (
    <Button onClick={() => setCriando(true)}>
      <Plus aria-hidden />
      <span className="hidden sm:inline">Nova empresa</span>
      <span className="sm:hidden">Nova</span>
    </Button>
  );

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoPainel
        titulo="Empresas"
        descricao="As empresas clientes, o conteúdo que cada uma contratou e por quanto tempo as conversas com o tutor ficam guardadas."
        acoes={botaoNova}
      />

      {empresas.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma empresa cliente ainda"
          nivel="h2"
          acao={
            <Button onClick={() => setCriando(true)}>
              <Plus aria-hidden />
              Cadastrar a primeira
            </Button>
          }
        >
          Cadastre a empresa, escolha as jornadas e os cursos do pacote e o
          prazo das conversas do tutor. Os alunos dela só veem o que estiver no
          pacote.
        </EstadoVazio>
      ) : (
        <>
          <section
            aria-labelledby="titulo-alcance"
            className="flex flex-col gap-3"
          >
            <div className="flex items-center gap-1">
              <h2 id="titulo-alcance" className="sr-only">
                Alcance das jornadas
              </h2>
              <RotuloSecao>Quem tem cada jornada</RotuloSecao>
              <Definicao sobre="quem tem cada jornada">
                Uma empresa tem a jornada quando o pacote inclui a jornada
                inteira ou ao menos um curso avulso dela. Toque numa jornada
                para ver só essas empresas.
              </Definicao>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <li>
                <div className="flex h-full flex-col gap-2 rounded-cartao bg-card p-5">
                  <span className="flex items-center gap-2 text-sm font-bold text-muted-foreground">
                    <Building2 aria-hidden className="size-4" />
                    Empresas clientes
                  </span>
                  <span className="text-numero font-black">
                    {empresas.length}
                  </span>
                </div>
              </li>
              {catalogo.jornadas.map((jornada) => {
                const comJornada = lidas.map(({ leitura }) =>
                  leitura.porJornada.find(
                    (item) => item.jornada.id === jornada.id,
                  ),
                );
                const inteira = comJornada.filter(
                  (item) => item !== undefined && item.modo === "inteira",
                ).length;
                const avulsa = comJornada.filter(
                  (item) => item !== undefined && item.modo === "alguns",
                ).length;
                const selecionada = jornadaFiltro === jornada.id;
                return (
                  <li key={jornada.id}>
                    <button
                      type="button"
                      aria-pressed={selecionada}
                      onClick={() =>
                        setJornadaFiltro(selecionada ? null : jornada.id)
                      }
                      className={cn(
                        "relative flex h-full w-full cursor-pointer flex-col gap-2 overflow-hidden rounded-cartao bg-card p-5 pl-7 text-left transition-shadow hover:ring-1 hover:ring-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        selecionada &&
                          "ring-2 ring-dark hover:ring-2 hover:ring-dark",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "absolute inset-y-0 left-0 w-2",
                          corDoPilar[jornada.pilar].preenchimento,
                        )}
                      />
                      <span className="text-sm font-bold text-muted-foreground">
                        {jornada.nome} · {jornada.tema}
                      </span>
                      <span className="flex items-baseline gap-2">
                        <span className="text-numero font-black">
                          {inteira + avulsa}
                        </span>
                        <span className="font-bold text-muted-foreground">
                          de {empresas.length}
                        </span>
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {plural(inteira, "inteira", "inteiras")} · {avulsa} com
                        cursos avulsos
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section
            aria-labelledby="titulo-lista"
            className="flex flex-col gap-4"
          >
            <h2 id="titulo-lista" className="sr-only">
              Lista de empresas
            </h2>
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="relative w-full md:max-w-sm">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  type="search"
                  aria-label="Buscar empresa pelo nome"
                  placeholder="Buscar empresa"
                  value={busca}
                  onChange={(evento) => setBusca(evento.target.value)}
                  className="pl-11"
                />
              </div>
              <p
                className="text-sm font-bold text-muted-foreground"
                aria-live="polite"
              >
                {jornadaFiltrada === undefined
                  ? plural(visiveis.length, "empresa", "empresas")
                  : `${plural(visiveis.length, "empresa", "empresas")} com ${jornadaFiltrada.nome}`}
                {jornadaFiltrada === undefined ? null : (
                  <>
                    {" · "}
                    <button
                      type="button"
                      className="cursor-pointer underline underline-offset-4"
                      onClick={() => setJornadaFiltro(null)}
                    >
                      ver todas
                    </button>
                  </>
                )}
              </p>
            </div>

            {visiveis.length === 0 && filtrando ? (
              <EstadoVazio
                titulo="Nenhuma empresa com esses filtros"
                acao={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setBusca("");
                      setJornadaFiltro(null);
                    }}
                  >
                    Limpar filtros
                  </Button>
                }
              >
                Tente outro nome ou mostre todas as jornadas.
              </EstadoVazio>
            ) : (
              <ul className="flex flex-col gap-2">
                {visiveis.map(({ empresa, leitura }) => (
                  <li key={empresa.id}>
                    <LinhaEmpresa
                      empresa={empresa}
                      liberados={leitura.liberados.length}
                      naoPublicados={
                        leitura.liberados.length - leitura.publicados
                      }
                      marcas={<MarcasDoPacote leitura={leitura} />}
                      resumo={resumoDoPacote(
                        leitura.jornadasInteiras,
                        leitura.cursosAvulsos,
                      )}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {criando ? (
        <NovaEmpresa catalogo={catalogo} aoFechar={() => setCriando(false)} />
      ) : null}
    </div>
  );
}

const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter((parte) => parte.length > 0)
    .slice(0, 2)
    .map((parte) => parte.charAt(0).toLocaleUpperCase("pt-BR"))
    .join("");

function LinhaEmpresa({
  empresa,
  liberados,
  naoPublicados,
  marcas,
  resumo,
}: {
  empresa: Empresa;
  liberados: number;
  naoPublicados: number;
  marcas: ReactNode;
  resumo: string;
}) {
  return (
    <Link
      to="/plataforma/empresas/$empresaId"
      params={{ empresaId: empresa.id }}
      className="group flex flex-col gap-4 rounded-cartao bg-card p-5 transition-shadow hover:ring-1 hover:ring-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:flex-row md:items-center md:gap-6 md:p-6"
    >
      <span className="flex min-w-0 flex-1 items-start gap-4">
        <span
          aria-hidden
          className="grid size-12 shrink-0 place-items-center rounded-redondo bg-background font-black"
        >
          {iniciais(empresa.nome)}
        </span>
        <span className="flex min-w-0 flex-col gap-2">
          <span className="text-lg font-black tracking-[-0.02em]">
            {empresa.nome}
          </span>
          <span className="text-sm text-muted-foreground">{resumo}</span>
          {marcas}
        </span>
      </span>
      <span className="grid grid-cols-2 gap-4 border-t border-border pt-4 md:w-80 md:shrink-0 md:border-t-0 md:pt-0">
        <span className="flex flex-col">
          <span className="text-titulo-3">{liberados}</span>
          <span className="text-sm text-muted-foreground">
            {liberados === 1 ? "curso liberado" : "cursos liberados"}
            {naoPublicados > 0 ? `, ${naoPublicados} sem publicar` : null}
          </span>
        </span>
        <span className="flex flex-col">
          <span className="flex items-center gap-2 text-titulo-3">
            <MessagesSquare
              aria-hidden
              className="size-4 text-muted-foreground"
            />
            {empresa.retencao.conversasTutorDias}
          </span>
          <span className="text-sm text-muted-foreground">
            {empresa.retencao.conversasTutorDias === 1
              ? "dia de guarda das conversas"
              : "dias de guarda das conversas"}
          </span>
        </span>
      </span>
      <ArrowRight
        aria-hidden
        className="hidden size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 md:block"
      />
    </Link>
  );
}

function NovaEmpresa({
  catalogo,
  aoFechar,
}: {
  catalogo: CatalogoPacote;
  aoFechar: () => void;
}) {
  const { cliente } = Route.useRouteContext();
  const navegar = useNavigate();
  const [nome, setNome] = useState("");
  const [pacote, setPacote] = useState<PacoteContratado>({
    jornadas: [],
    cursos: [],
  });
  const [dias, setDias] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const leitura = lerPacote(pacote, catalogo);

  async function criar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    const prazo = diasValidos(dias);
    if (prazo === null) {
      setErro("Escreva o prazo das conversas em dias, um número inteiro.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await executar((signal) =>
      cliente.empresas.criar(
        {
          nome: nome.trim(),
          pacote: limparPacote(pacote, catalogo.cursos),
          retencao: { conversasTutorDias: prazo },
        },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("cadastrar a empresa", resultado));
      return;
    }
    await navegar({
      to: "/plataforma/empresas/$empresaId",
      params: { empresaId: resultado.valor.id },
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(abrir) => {
        if (!abrir && !enviando) aoFechar();
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto md:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nova empresa</DialogTitle>
          <DialogDescription>
            Os alunos da empresa só veem os cursos do pacote. Tudo aqui pode
            mudar depois, na página da empresa.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-8"
          onSubmit={(evento) => void criar(evento)}
        >
          <Campo id="nova-empresa-nome" rotulo="Nome da empresa">
            <Input
              id="nova-empresa-nome"
              required
              autoComplete="organization"
              disabled={enviando}
              value={nome}
              onChange={(evento) => setNome(evento.target.value)}
            />
          </Campo>

          <section
            aria-labelledby="nova-empresa-pacote"
            className="flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1">
              <p id="nova-empresa-pacote" className="font-bold">
                Pacote inicial
              </p>
              <p className="text-sm text-muted-foreground">
                Uma jornada inteira libera todos os cursos dela, inclusive os
                que forem criados depois. Fora isso, escolha cursos avulsos.
              </p>
            </div>
            <EditorPacote
              catalogo={catalogo}
              pacote={pacote}
              aoMudar={setPacote}
              desabilitado={enviando}
              superficie="dialogo"
            />
            <p
              className={cn(
                "rounded-quadro px-4 py-3 text-sm font-bold",
                leitura.liberados.length === 0 ? "bg-amarelo" : "bg-background",
              )}
              aria-live="polite"
            >
              {leitura.liberados.length === 0
                ? "Nenhum curso escolhido. Dá para cadastrar assim e montar o pacote depois, mas os alunos vão encontrar o catálogo vazio."
                : `${resumoDoPacote(leitura.jornadasInteiras, leitura.cursosAvulsos)}: ${plural(leitura.liberados.length, "curso liberado", "cursos liberados")}.`}
            </p>
          </section>

          <CampoRetencao
            id="nova-empresa-dias"
            dias={dias}
            aoMudar={setDias}
            desabilitado={enviando}
          />

          {erro === null ? null : <AvisoFalha>{erro}</AvisoFalha>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={enviando}
              onClick={aoFechar}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {enviando ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : null}
              {enviando ? "Cadastrando" : "Cadastrar e abrir"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EsqueletoEmpresas() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      <span className="sr-only">Carregando as empresas</span>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-5 w-72 max-w-full" />
        </div>
        <Skeleton className="h-12 w-36 rounded-pilula" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-32 rounded-cartao" />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {[0, 1, 2].map((item) => (
          <Skeleton key={item} className="h-28 rounded-cartao" />
        ))}
      </div>
    </div>
  );
}
