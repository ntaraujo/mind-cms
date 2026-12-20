import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import {
  minimoPessoasNoDashboardDaEmpresa,
  type AulaAbandono,
  type AulaId,
  type CursoDetalhe,
  type EventoAoVivoResumo,
  type EventoPresenca,
  type Jornada,
  type Pilar,
} from "@mind/contrato";

import { BarraProgresso, corDoPilar } from "../../componentes/pilar";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { FiltrosDoPainel } from "@/componentes/filtros-painel";
import {
  formatarDataCurta,
  formatarDataLonga,
  plural,
  porcentagem,
} from "../../lib/formato";
import { intervaloDoPeriodo, lerRecorte } from "../../lib/periodo-painel";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/dashboard")({
  validateSearch: lerRecorte,
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { cliente }, deps }) => {
    const intervalo = intervaloDoPeriodo(deps.periodo, new Date());
    const [dashboard, catalogo, eventos] = await Promise.all([
      cliente.metricas.dashboard({
        ...intervalo,
        jornadaId: deps.jornada === "todas" ? null : deps.jornada,
        // O admin lê só a própria empresa; o servidor decide qual é.
        empresaId: null,
      }),
      cliente.conteudo.catalogo(),
      // Eventos ao Vivo é dono do nome; Métricas só conta por id.
      cliente.eventosAoVivo.daEmpresa({}),
    ]);
    // Métricas devolve ids; os nomes são do Conteúdo, um curso por vez.
    const cursosComAbandono = [
      ...new Set(dashboard.aulasMaisAbandono.map((aula) => aula.cursoId)),
    ];
    // Se o Conteúdo falhar, falha só a seção das aulas, com a causa; os
    // números de Métricas continuam na tela.
    const leituras = await Promise.allSettled(
      cursosComAbandono.map((cursoId) => cliente.conteudo.curso({ cursoId })),
    );
    const causas = leituras.flatMap((leitura) =>
      leitura.status === "rejected"
        ? [
            leitura.reason instanceof Error
              ? leitura.reason.message
              : String(leitura.reason),
          ]
        : [],
    );
    const nomesDasAulas: NomesDasAulas =
      causas.length > 0
        ? { ok: false, causa: causas.join("; ") }
        : {
            ok: true,
            nomes: indexarAulas(
              leituras.flatMap((leitura) =>
                leitura.status === "fulfilled" ? [leitura.value] : [],
              ),
            ),
          };
    return {
      intervalo,
      dashboard,
      jornadas: catalogo.jornadas.map(({ jornada }) => jornada),
      nomesDasAulas,
      eventos,
    };
  },
  head: () => ({ meta: [{ title: "Dashboard · Painel da empresa" }] }),
  component: TelaDashboard,
});

const numero = new Intl.NumberFormat("pt-BR");

/** Quantas aulas a lista mostra antes de a pessoa pedir todas. */
const AULAS_VISIVEIS = 5;

export interface AulaNomeada {
  readonly titulo: string;
  readonly curso: string;
  readonly pilar: Pilar;
}

export type NomesDasAulas =
  | { readonly ok: true; readonly nomes: ReadonlyMap<AulaId, AulaNomeada> }
  | { readonly ok: false; readonly causa: string };

const indexarAulas = (
  cursos: readonly { curso: CursoDetalhe; jornada: Jornada }[],
): ReadonlyMap<AulaId, AulaNomeada> =>
  new Map(
    cursos.flatMap(({ curso, jornada }) =>
      curso.modulos.flatMap((modulo) =>
        modulo.aulas.map((aula): [AulaId, AulaNomeada] => [
          aula.id,
          { titulo: aula.titulo, curso: curso.titulo, pilar: jornada.pilar },
        ]),
      ),
    ),
  );

function Indicador({
  titulo,
  valor,
  definicao,
}: {
  titulo: string;
  valor: string | null;
  definicao: string;
}) {
  return (
    <Card className="gap-4 p-6 md:p-8">
      <h2 className="text-base font-bold">{titulo}</h2>
      {valor === null ? (
        <p className="text-titulo-3">Oculto neste recorte</p>
      ) : (
        <p className="text-numero font-black">{valor}</p>
      )}
      <p className="text-sm text-muted-foreground">
        {valor === null
          ? `Menos de ${minimoPessoasNoDashboardDaEmpresa} pessoas no recorte. O número aparece quando o grupo for maior, para ninguém ser identificado.`
          : definicao}
      </p>
      {valor === null ? (
        <p className="text-sm text-muted-foreground">{definicao}</p>
      ) : null}
    </Card>
  );
}

function LinhaAbandono({
  aula,
  nome,
}: {
  aula: AulaAbandono;
  nome: AulaNomeada;
}) {
  return (
    <li className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_200px_auto] md:items-center md:gap-6">
      <div className="min-w-0">
        <p className="font-bold">{nome.titulo}</p>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <span
            aria-hidden
            className={cn(
              "size-2 shrink-0 rounded-redondo",
              corDoPilar[nome.pilar].preenchimento,
            )}
          />
          {nome.curso}
        </p>
      </div>
      <BarraProgresso
        fracao={aula.taxaAbandono}
        pilar={nome.pilar}
        rotulo={`${porcentagem(aula.taxaAbandono)} pararam em ${nome.titulo}`}
      />
      <p className="flex items-baseline gap-2 md:flex-col md:items-end md:gap-0">
        <span className="text-titulo-3">{porcentagem(aula.taxaAbandono)}</span>
        <span className="text-sm text-muted-foreground">
          {aula.abandonaram} de {plural(aula.iniciaram, "pessoa", "pessoas")}
        </span>
      </p>
    </li>
  );
}

function AulasComMaisAbandono({
  aulas,
  nomesDasAulas,
}: {
  aulas: readonly AulaAbandono[];
  nomesDasAulas: NomesDasAulas;
}) {
  const [todas, setTodas] = useState(false);
  const visiveis = todas ? aulas : aulas.slice(0, AULAS_VISIVEIS);
  const linhas = nomesDasAulas.ok
    ? aulas.map((aula) => ({
        aula,
        nome: nomesDasAulas.nomes.get(aula.aulaId),
      }))
    : [];
  const semNome = linhas.filter(({ nome }) => nome === undefined).length;
  // A falha dos nomes fica nesta seção; os indicadores acima continuam.
  const falha = !nomesDasAulas.ok
    ? `Não conseguimos os nomes das aulas no catálogo: ${nomesDasAulas.causa}`
    : semNome > 0
      ? `${plural(semNome, "aula do ranking não veio", "aulas do ranking não vieram")} no catálogo da empresa, então a lista não pode ser montada.`
      : null;

  return (
    <Card className="gap-2 p-6 md:p-8">
      <h2 className="text-titulo-3">Aulas com mais abandono</h2>
      <p className="leitura text-sm text-muted-foreground">
        Para cada aula: pessoas que a iniciaram e não a concluíram nem iniciaram
        uma aula seguinte do mesmo curso, divididas pelas pessoas que a
        iniciaram. Só entram aulas iniciadas por{" "}
        {minimoPessoasNoDashboardDaEmpresa} pessoas ou mais.
      </p>
      {falha !== null ? (
        <p
          role="alert"
          className="mt-4 rounded-quadro bg-amarelo px-4 py-3 font-bold"
        >
          {falha}
        </p>
      ) : aulas.length === 0 ? (
        <p className="pt-4 font-bold">
          Nenhuma aula foi iniciada por {minimoPessoasNoDashboardDaEmpresa}{" "}
          pessoas ou mais neste recorte.
        </p>
      ) : (
        <>
          <ol className="divide-y divide-border">
            {visiveis.map((aula) => {
              const item = linhas.find((linha) => linha.aula === aula);
              return item === undefined || item.nome === undefined ? null : (
                <LinhaAbandono
                  key={`${aula.cursoId}|${aula.aulaId}`}
                  aula={aula}
                  nome={item.nome}
                />
              );
            })}
          </ol>
          {aulas.length > AULAS_VISIVEIS ? (
            <div className="pt-2">
              <Button variant="outline" onClick={() => setTodas(!todas)}>
                {todas
                  ? `Mostrar só as ${AULAS_VISIVEIS} primeiras`
                  : `Mostrar as ${aulas.length} aulas`}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}

function LinhaEvento({
  presenca,
  evento,
  jornada,
}: {
  presenca: EventoPresenca;
  evento: EventoAoVivoResumo;
  jornada: Jornada;
}) {
  const fracao =
    presenca.inscritos === 0 ? 0 : presenca.presentes / presenca.inscritos;
  // Um evento que ainda vai acontecer não tem presença para contar.
  const aconteceu = Date.parse(evento.inicio) <= Date.now();
  return (
    <li className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_200px_auto] md:items-center md:gap-6">
      <div className="min-w-0">
        <p className="font-bold">{evento.titulo}</p>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <span
            aria-hidden
            className={cn(
              "size-2 shrink-0 rounded-redondo",
              corDoPilar[jornada.pilar].preenchimento,
            )}
          />
          {formatarDataCurta(evento.inicio)} · {jornada.nome}
          {aconteceu ? null : " · ainda vai acontecer"}
        </p>
      </div>
      {aconteceu ? (
        <BarraProgresso
          fracao={fracao}
          pilar={jornada.pilar}
          rotulo={`${presenca.presentes} presentes de ${presenca.inscritos} inscritos em ${evento.titulo}`}
        />
      ) : (
        <span aria-hidden />
      )}
      <p className="flex items-baseline gap-2 md:flex-col md:items-end md:gap-0">
        <span className="text-titulo-3">
          {numero.format(aconteceu ? presenca.presentes : presenca.inscritos)}
        </span>
        <span className="text-sm text-muted-foreground">
          {aconteceu
            ? `presentes de ${plural(presenca.inscritos, "inscrito", "inscritos")}`
            : plural(presenca.inscritos, "inscrito", "inscritos")}
        </span>
      </p>
    </li>
  );
}

function InscritosEPresentes({
  presencas,
  eventos,
  jornadas,
}: {
  presencas: readonly EventoPresenca[];
  eventos: readonly EventoAoVivoResumo[];
  jornadas: readonly Jornada[];
}) {
  const porId = new Map(eventos.map((evento) => [evento.id, evento]));
  const linhas = presencas.map((presenca) => {
    const evento = porId.get(presenca.eventoId);
    const jornada =
      evento === undefined
        ? undefined
        : jornadas.find((item) => item.id === evento.jornadaId);
    return { presenca, evento, jornada };
  });
  // A falha de um nome fica nesta seção; os outros números continuam na tela.
  const faltando = linhas.filter(
    (linha) => linha.evento === undefined || linha.jornada === undefined,
  );

  return (
    <Card className="gap-2 p-6 md:p-8">
      <h2 className="text-titulo-3">Inscritos e presentes por evento</h2>
      <p className="leitura text-sm text-muted-foreground">
        Pessoas da empresa inscritas em cada evento no período e, delas, as que
        tiveram presença registrada. Só entram eventos com{" "}
        {minimoPessoasNoDashboardDaEmpresa} pessoas ou mais.
      </p>
      {faltando.length > 0 ? (
        <p
          role="alert"
          className="mt-4 rounded-quadro bg-amarelo px-4 py-3 font-bold"
        >
          Não conseguimos montar esta lista:{" "}
          {faltando.length === 1
            ? "um evento contado"
            : `${faltando.length} eventos contados`}{" "}
          no período não veio na lista de eventos da empresa ou não tem a
          jornada no pacote.
        </p>
      ) : presencas.length === 0 ? (
        <p className="pt-4 font-bold">
          Nenhum evento com {minimoPessoasNoDashboardDaEmpresa} pessoas ou mais
          neste recorte.
        </p>
      ) : (
        <ol className="divide-y divide-border">
          {linhas.map(({ presenca, evento, jornada }) =>
            evento === undefined || jornada === undefined ? null : (
              <LinhaEvento
                key={presenca.eventoId}
                presenca={presenca}
                evento={evento}
                jornada={jornada}
              />
            ),
          )}
        </ol>
      )}
    </Card>
  );
}

function TelaDashboard() {
  const { intervalo, dashboard, jornadas, nomesDasAulas, eventos } =
    Route.useLoaderData();
  const { periodo, jornada } = Route.useSearch();
  const { empresa } = Route.useRouteContext();
  const navegar = Route.useNavigate();
  const jornadaEscolhida =
    jornada === "todas" ? null : jornadas.find((item) => item.id === jornada);
  if (jornadaEscolhida === undefined) {
    throw new Error(`A jornada ${jornada} não faz parte do pacote da empresa`);
  }

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <header className="flex flex-col gap-3">
        <p className="rotulo">{empresa.nome}</p>
        <h1 className="text-titulo-2 md:text-titulo-1">Dashboard</h1>
        <p className="text-muted-foreground">
          De {formatarDataLonga(intervalo.inicio)} a{" "}
          {formatarDataLonga(intervalo.fim)} ·{" "}
          {jornadaEscolhida === null
            ? "todas as jornadas do pacote"
            : `jornada ${jornadaEscolhida.nome}`}
        </p>
      </header>

      <FiltrosDoPainel
        recorte={{ periodo, jornada }}
        jornadas={jornadas}
        aoMudar={(recorte) => void navegar({ search: recorte })}
      />

      <section
        aria-label="Indicadores do período"
        className="grid gap-4 md:grid-cols-2"
      >
        <Indicador
          titulo="Matrículas"
          valor={
            dashboard.matriculas === null
              ? null
              : numero.format(dashboard.matriculas)
          }
          definicao="Matrículas em cursos criadas no período."
        />
        <Indicador
          titulo="Taxa de conclusão"
          valor={
            dashboard.taxaConclusao === null
              ? null
              : porcentagem(dashboard.taxaConclusao)
          }
          definicao="Pessoas matriculadas no período que concluíram ao menos um curso, divididas pelas pessoas matriculadas no período."
        />
      </section>

      <AulasComMaisAbandono
        aulas={dashboard.aulasMaisAbandono}
        nomesDasAulas={nomesDasAulas}
      />

      <InscritosEPresentes
        presencas={dashboard.eventos}
        eventos={eventos}
        jornadas={jornadas}
      />
    </div>
  );
}
