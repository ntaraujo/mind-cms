import { useState, type FormEvent } from "react";
import { Link, createFileRoute, useBlocker } from "@tanstack/react-router";
import { ArrowLeft, CircleCheck, LoaderCircle } from "lucide-react";

import type { Empresa, PacoteContratado } from "@mind/contrato";

import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import {
  AvisoFalha,
  FalhaDaTela,
  RotuloSecao,
} from "@/componentes/plataforma/estados";
import {
  EditorPacote,
  MarcasDoPacote,
  OQueOAlunoVe,
  lerPacote,
  limparPacote,
  mesmoPacote,
  ordenarJornadas,
  resumoDoPacote,
  semAusentes,
  type CatalogoPacote,
} from "@/componentes/plataforma/pacote-empresa";
import {
  CampoRetencao,
  ExplicacaoRetencao,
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
import { Skeleton } from "@/componentes/ui/skeleton";
import { lerTodasAsJornadas, lerTodosOsCursos } from "@/lib/conteudo-paginado";
import { executar, motivoDaFalha } from "@/lib/chamada";
import { formatarHora, plural } from "@/lib/formato";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/plataforma/empresas/$empresaId")({
  // A tela copia os dados para editar; sem cache, quem volta vê o que mudou.
  gcTime: 0,
  loader: async ({ context: { cliente }, params }) => {
    const [empresas, jornadas, cursos] = await Promise.all([
      executar((signal) => cliente.empresas.listar(undefined, { signal })),
      lerTodasAsJornadas(cliente),
      lerTodosOsCursos(cliente),
    ]);
    if (!empresas.ok) return empresas;
    if (!jornadas.ok) return jornadas;
    if (!cursos.ok) return cursos;
    const empresa = empresas.valor.find((item) => item.id === params.empresaId);
    const catalogo: CatalogoPacote = {
      jornadas: ordenarJornadas(jornadas.valor),
      cursos: cursos.valor,
    };
    return {
      ok: true as const,
      valor:
        empresa === undefined
          ? { encontrada: false as const }
          : { encontrada: true as const, empresa, catalogo },
    };
  },
  pendingComponent: EsqueletoEmpresa,
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData !== undefined &&
          loaderData.ok &&
          loaderData.valor.encontrada
            ? `${loaderData.valor.empresa.nome} · Empresas · Plataforma`
            : "Empresa · Plataforma",
      },
    ],
  }),
  component: TelaEmpresa,
});

/** Como terminou o último envio de uma seção. */
type Envio =
  | { readonly estado: "parado" }
  | { readonly estado: "enviando" }
  | { readonly estado: "salvo"; readonly em: Date }
  | { readonly estado: "falhou"; readonly motivo: string };

const parado: Envio = { estado: "parado" };

function TelaEmpresa() {
  const leitura = Route.useLoaderData();
  const { empresaId } = Route.useParams();
  if (!leitura.ok) return <FalhaDaTela titulo="a empresa" falha={leitura} />;
  if (!leitura.valor.encontrada) return <EmpresaNaoEncontrada />;
  return (
    <DetalheEmpresa
      key={empresaId}
      inicial={leitura.valor.empresa}
      catalogo={leitura.valor.catalogo}
    />
  );
}

function VoltarParaLista() {
  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="-ml-3">
        <Link to="/plataforma/empresas">
          <ArrowLeft aria-hidden />
          Empresas
        </Link>
      </Button>
    </div>
  );
}

function EmpresaNaoEncontrada() {
  return (
    <section className="flex max-w-xl flex-col gap-4 py-12">
      <p className="rotulo">Não encontrada</p>
      <h1 className="text-titulo-2">Esta empresa não está na lista.</h1>
      <p className="leitura text-muted-foreground">
        O endereço pode estar errado ou incompleto. Volte para a lista e abra a
        empresa por lá.
      </p>
      <div>
        <Button asChild>
          <Link to="/plataforma/empresas">
            <ArrowLeft aria-hidden />
            Ver todas as empresas
          </Link>
        </Button>
      </div>
    </section>
  );
}

function DetalheEmpresa({
  inicial,
  catalogo,
}: {
  inicial: Empresa;
  catalogo: CatalogoPacote;
}) {
  const { cliente } = Route.useRouteContext();
  const [salva, setSalva] = useState(inicial);

  const [pacote, setPacote] = useState<PacoteContratado>(inicial.pacote);
  // Recria o editor quando o pacote volta ao salvo, para ele esquecer as
  // jornadas abertas em "Alguns cursos" sem curso marcado.
  const [versaoEditor, setVersaoEditor] = useState(0);
  const [envioPacote, setEnvioPacote] = useState<Envio>(parado);

  const [dias, setDias] = useState(String(inicial.retencao.conversasTutorDias));
  const [envioRetencao, setEnvioRetencao] = useState<Envio>(parado);

  const leituraSalva = lerPacote(salva.pacote, catalogo);
  const leituraRascunho = lerPacote(pacote, catalogo);
  const pacoteAlterado = !mesmoPacote(
    limparPacote(pacote, catalogo.cursos),
    limparPacote(salva.pacote, catalogo.cursos),
  );
  const retencaoAlterada =
    dias.trim() !== String(salva.retencao.conversasTutorDias);
  const prazoDigitado = diasValidos(dias);

  const bloqueio = useBlocker({
    shouldBlockFn: () => pacoteAlterado || retencaoAlterada,
    enableBeforeUnload: pacoteAlterado || retencaoAlterada,
    withResolver: true,
  });

  const mudarPacote = (novo: PacoteContratado) => {
    setPacote(novo);
    if (envioPacote.estado !== "enviando") setEnvioPacote(parado);
  };

  const descartarPacote = () => {
    setPacote(salva.pacote);
    setVersaoEditor((versao) => versao + 1);
    setEnvioPacote(parado);
  };

  async function salvarPacote() {
    if (envioPacote.estado === "enviando") return;
    setEnvioPacote({ estado: "enviando" });
    const resultado = await executar((signal) =>
      cliente.empresas.alterarPacote(
        {
          empresaId: salva.id,
          pacote: limparPacote(pacote, catalogo.cursos),
        },
        { signal },
      ),
    );
    if (!resultado.ok) {
      setEnvioPacote({
        estado: "falhou",
        motivo: motivoDaFalha("salvar o pacote", resultado),
      });
      return;
    }
    setSalva((atual) => ({ ...atual, pacote: resultado.valor }));
    setPacote(resultado.valor);
    setVersaoEditor((versao) => versao + 1);
    setEnvioPacote({ estado: "salvo", em: new Date() });
  }

  async function salvarRetencao(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (envioRetencao.estado === "enviando") return;
    if (prazoDigitado === null) {
      setEnvioRetencao({
        estado: "falhou",
        motivo: "Escreva o prazo em dias, um número inteiro a partir de 1.",
      });
      return;
    }
    setEnvioRetencao({ estado: "enviando" });
    const resultado = await executar((signal) =>
      cliente.empresas.alterarRetencao(
        {
          empresaId: salva.id,
          retencao: { conversasTutorDias: prazoDigitado },
        },
        { signal },
      ),
    );
    if (!resultado.ok) {
      setEnvioRetencao({
        estado: "falhou",
        motivo: motivoDaFalha("salvar o prazo das conversas", resultado),
      });
      return;
    }
    setSalva((atual) => ({ ...atual, retencao: resultado.valor }));
    setDias(String(resultado.valor.conversasTutorDias));
    setEnvioRetencao({ estado: "salvo", em: new Date() });
  }

  const enviandoPacote = envioPacote.estado === "enviando";
  const enviandoRetencao = envioRetencao.estado === "enviando";
  const diasSalvos = salva.retencao.conversasTutorDias;

  return (
    <div className="flex flex-col gap-10">
      <CabecalhoPainel
        acima={<VoltarParaLista />}
        titulo={salva.nome}
        descricao="O conteúdo que a empresa contratou e por quanto tempo as conversas dos alunos com o tutor ficam guardadas."
      />

      <section aria-label="Resumo" className="grid gap-3 sm:grid-cols-3">
        <Numero
          valor={String(leituraSalva.liberados.length)}
          rotulo={
            leituraSalva.liberados.length === 1
              ? "curso liberado"
              : "cursos liberados"
          }
          detalhe={
            leituraSalva.liberados.length === leituraSalva.publicados
              ? "Todos publicados."
              : `${leituraSalva.publicados} publicados, os outros aparecem quando forem.`
          }
        />
        <div className="flex flex-col gap-3 rounded-cartao bg-card px-6 py-5">
          <span className="font-bold text-muted-foreground">
            {resumoDoPacote(
              leituraSalva.jornadasInteiras,
              leituraSalva.cursosAvulsos,
            )}
          </span>
          <MarcasDoPacote leitura={leituraSalva} />
        </div>
        <Numero
          valor={String(diasSalvos)}
          rotulo={diasSalvos === 1 ? "dia" : "dias"}
          detalhe="de guarda das conversas com o tutor."
        />
      </section>

      <section aria-labelledby="titulo-pacote" className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <RotuloSecao>Conteúdo</RotuloSecao>
          <h2 id="titulo-pacote" className="text-titulo-2">
            Pacote contratado
          </h2>
          <p className="leitura text-muted-foreground">
            Inclua uma jornada inteira para liberar todos os cursos dela,
            inclusive os que forem criados depois. Ou escolha só alguns cursos
            da jornada.
          </p>
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <EditorPacote
            key={versaoEditor}
            catalogo={catalogo}
            pacote={pacote}
            aoMudar={mudarPacote}
            desabilitado={enviandoPacote}
            superficie="pagina"
          />
          <aside
            aria-label="Resumo do pacote e salvar"
            className="flex flex-col gap-5 rounded-cartao bg-card p-6 lg:sticky lg:top-6"
          >
            <OQueOAlunoVe
              leitura={leituraRascunho}
              antes={pacoteAlterado ? leituraSalva : null}
              aoTirarAusentes={
                enviandoPacote
                  ? null
                  : () => mudarPacote(semAusentes(pacote, leituraRascunho))
              }
            />
            <div className="flex flex-col gap-3 border-t border-border pt-5">
              <EstadoEnvio
                envio={envioPacote}
                alterado={pacoteAlterado}
                textoSalvo="Pacote salvo. O catálogo dos alunos já segue o pacote novo."
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={!pacoteAlterado || enviandoPacote}
                  onClick={() => void salvarPacote()}
                >
                  {enviandoPacote ? (
                    <LoaderCircle aria-hidden className="animate-spin" />
                  ) : null}
                  {enviandoPacote ? "Salvando" : "Salvar pacote"}
                </Button>
                {pacoteAlterado ? (
                  <Button
                    variant="outline"
                    disabled={enviandoPacote}
                    onClick={descartarPacote}
                  >
                    Descartar
                  </Button>
                ) : null}
              </div>
            </div>
          </aside>
        </div>
      </section>

      <section
        aria-labelledby="titulo-privacidade"
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col gap-2">
          <RotuloSecao>LGPD</RotuloSecao>
          <h2 id="titulo-privacidade" className="text-titulo-2">
            Privacidade e retenção
          </h2>
          <p className="leitura text-muted-foreground">
            Por quanto tempo as conversas dos alunos de {salva.nome} com o tutor
            ficam guardadas antes de serem apagadas.
          </p>
        </div>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <form
            className="flex flex-col gap-5 rounded-cartao bg-card p-6"
            onSubmit={(evento) => void salvarRetencao(evento)}
          >
            <CampoRetencao
              id="empresa-dias"
              dias={dias}
              aoMudar={(valor) => {
                setDias(valor);
                if (!enviandoRetencao) setEnvioRetencao(parado);
              }}
              desabilitado={enviandoRetencao}
            />
            {retencaoAlterada &&
            prazoDigitado !== null &&
            prazoDigitado < diasSalvos ? (
              <p className="rounded-quadro bg-amarelo px-4 py-3 text-sm font-bold">
                Prazo menor que o atual ({plural(diasSalvos, "dia", "dias")}):
                as conversas novas serão apagadas mais cedo. As que já existem
                não mudam.
              </p>
            ) : null}
            <EstadoEnvio
              envio={envioRetencao}
              alterado={retencaoAlterada}
              textoSalvo="Prazo salvo. Vale para as conversas que começarem a partir de agora."
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                disabled={!retencaoAlterada || enviandoRetencao}
              >
                {enviandoRetencao ? (
                  <LoaderCircle aria-hidden className="animate-spin" />
                ) : null}
                {enviandoRetencao ? "Salvando" : "Salvar prazo"}
              </Button>
              {retencaoAlterada ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={enviandoRetencao}
                  onClick={() => {
                    setDias(String(diasSalvos));
                    setEnvioRetencao(parado);
                  }}
                >
                  Descartar
                </Button>
              ) : null}
            </div>
          </form>
          <div className="flex flex-col gap-4 rounded-cartao bg-card p-6">
            <h3 className="font-bold">O que acontece com as conversas</h3>
            <ExplicacaoRetencao
              dias={retencaoAlterada ? prazoDigitado : diasSalvos}
            />
          </div>
        </div>
      </section>

      {bloqueio.status === "blocked" ? (
        <Dialog
          open
          onOpenChange={(abrir) => {
            if (!abrir) bloqueio.reset();
          }}
        >
          <DialogContent showCloseButton={false} className="md:max-w-md">
            <DialogHeader>
              <DialogTitle>Sair sem salvar?</DialogTitle>
              <DialogDescription>
                {pacoteAlterado && retencaoAlterada
                  ? "As mudanças no pacote e no prazo das conversas ainda não foram salvas."
                  : pacoteAlterado
                    ? "As mudanças no pacote ainda não foram salvas."
                    : "A mudança no prazo das conversas ainda não foi salva."}{" "}
                Se sair agora, elas se perdem.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={bloqueio.reset}>
                Continuar editando
              </Button>
              <Button variant="destructive" onClick={bloqueio.proceed}>
                Sair sem salvar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

function Numero({
  valor,
  rotulo,
  detalhe,
}: {
  valor: string;
  rotulo: string;
  detalhe: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-cartao bg-card px-6 py-5">
      <span className="flex items-baseline gap-3">
        <span className="text-numero font-black">{valor}</span>
        <span className="font-bold text-muted-foreground">{rotulo}</span>
      </span>
      <span className="text-sm text-muted-foreground">{detalhe}</span>
    </div>
  );
}

/** Linha de estado de uma seção: mudança pendente, salvo ou falhou. */
function EstadoEnvio({
  envio,
  alterado,
  textoSalvo,
}: {
  envio: Envio;
  alterado: boolean;
  textoSalvo: string;
}) {
  if (envio.estado === "falhou") return <AvisoFalha>{envio.motivo}</AvisoFalha>;
  if (envio.estado === "salvo")
    return (
      <p
        role="status"
        className="flex items-start gap-3 rounded-quadro bg-check-16 px-4 py-3 text-sm font-bold"
      >
        <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          {textoSalvo}{" "}
          <span className="font-normal text-muted-foreground">
            Às {formatarHora(envio.em.toISOString())}.
          </span>
        </span>
      </p>
    );
  return (
    <p
      role="status"
      className={cn(
        "text-sm",
        alterado ? "font-bold" : "text-muted-foreground",
      )}
    >
      {envio.estado === "enviando"
        ? "Salvando…"
        : alterado
          ? "Há mudanças que ainda não foram salvas."
          : "Sem mudanças para salvar."}
    </p>
  );
}

function EsqueletoEmpresa() {
  return (
    <div className="flex flex-col gap-10" aria-busy="true">
      <span className="sr-only">Carregando a empresa</span>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-28 rounded-pilula" />
        <Skeleton className="h-10 w-64 max-w-full" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <Skeleton key={item} className="h-28 rounded-cartao" />
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-40 rounded-cartao" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-cartao" />
      </div>
    </div>
  );
}
