import { useState, type ReactNode } from "react";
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
import { CabecalhoPainel, Definicao } from "@/componentes/cabecalho-painel";
import { GraficoSerie } from "@/componentes/grafico-serie";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { TelaErro } from "@/componentes/estados";
import { FiltrosDoPainel } from "@/componentes/filtros-painel";
import { formatarDataCurta, plural, porcentagem } from "../../lib/formato";
import {
  intervaloDoPeriodo,
  lerRecorte,
  recorteDoEndereco,
} from "../../lib/periodo-painel";
import { cn } from "@/lib/utils";
import { resultadoDe } from "@/lib/operacao-tela";

export const Route = createFileRoute("/admin/dashboard")({
  validateSearch: recorteDoEndereco,
  loaderDeps: ({ search }) => lerRecorte(search),
  loader: async ({ context: { cliente }, deps }) => {
    if (!deps.valido)
      return { ok: false, erro: new Error(deps.motivo) } as const;
    const intervalo = intervaloDoPeriodo(deps.periodo, new Date());
    const jornadaId = deps.jornada === "todas" ? null : deps.jornada;
    // O mesmo tamanho de período, logo antes, para os números terem com o
    // que comparar.
    const duracao = Date.parse(intervalo.fim) - Date.parse(intervalo.inicio);
    const anterior = {
      inicio: new Date(Date.parse(intervalo.inicio) - duracao).toISOString(),
      fim: intervalo.inicio,
    };
    // A falha de qualquer leitura chega à tela como valor, com a causa.
    const leitura = await resultadoDe(() =>
      Promise.all([
        // O admin lê só a própria empresa; o servidor decide qual é.
        cliente.metricas.dashboard({
          ...intervalo,
          jornadaId,
          empresaId: null,
        }),
        cliente.metricas.dashboard({ ...anterior, jornadaId, empresaId: null }),
        cliente.conteudo.catalogo(),
        // Eventos ao Vivo é dono do nome; Métricas só conta por id.
        cliente.eventosAoVivo.daEmpresa({}),
      ]),
    );
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    const [dashboard, dashboardAnterior, catalogo, eventos] = leitura.valor;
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
    const jornadas = catalogo.jornadas.map(({ jornada }) => jornada);
    // A jornada vem do endereço: fora do pacote, a tela mostra a falha.
    const jornadaEscolhida =
      deps.jornada === "todas"
        ? null
        : jornadas.find((item) => item.id === deps.jornada);
    if (jornadaEscolhida === undefined) {
      return {
        ok: false,
        erro: new Error(
          `A jornada ${deps.jornada} não faz parte do pacote da empresa`,
        ),
      } as const;
    }
    return {
      ok: true,
      recorte: { periodo: deps.periodo, jornada: deps.jornada },
      jornadaEscolhida,
      intervalo,
      dashboard,
      dashboardAnterior,
      jornadas,
      nomesDasAulas,
      eventos,
    } as const;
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

/** Diferença com o período anterior, ou nada quando não há com o que comparar. */
function Comparacao({ texto, sinal }: { texto: string; sinal: number }) {
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      {sinal > 0 ? (
        <TrendingUp aria-hidden className="size-4 text-foreground" />
      ) : sinal < 0 ? (
        <TrendingDown aria-hidden className="size-4 text-coral-escuro" />
      ) : (
        <Minus aria-hidden className="size-4" />
      )}
      {texto}
    </p>
  );
}

function Indicador({
  titulo,
  valor,
  definicao,
  comparacao,
  grafico,
}: {
  titulo: string;
  valor: string | null;
  definicao: string;
  comparacao: { texto: string; sinal: number } | null;
  grafico: ReactNode;
}) {
  return (
    <Card className="gap-3 p-6">
      <div className="flex items-center gap-1">
        <h2 className="text-base font-bold">{titulo}</h2>
        <Definicao sobre={titulo}>{definicao}</Definicao>
      </div>
      {valor === null ? (
        <>
          <p className="text-titulo-3">Oculto neste recorte</p>
          <p className="text-sm text-muted-foreground">
            Menos de {minimoPessoasNoDashboardDaEmpresa} pessoas. O número
            aparece com um grupo maior, para ninguém ser identificado.
          </p>
        </>
      ) : (
        <>
          <p className="text-numero font-black">{valor}</p>
          {comparacao === null ? (
            <p className="text-sm text-muted-foreground">
              Sem período anterior para comparar.
            </p>
          ) : (
            <Comparacao {...comparacao} />
          )}
        </>
      )}
      <div className="mt-auto pt-3">{grafico}</div>
    </Card>
  );
}

const ROTULO_ANTERIOR = "que no período anterior";

const compararMatriculas = (
  atual: number | null,
  anterior: number | null,
): { texto: string; sinal: number } | null => {
  if (atual === null || anterior === null) return null;
  const diferenca = atual - anterior;
  if (diferenca === 0) return { texto: `Igual ao período anterior`, sinal: 0 };
  return {
    texto: `${numero.format(Math.abs(diferenca))} ${diferenca > 0 ? "a mais" : "a menos"} ${ROTULO_ANTERIOR}`,
    sinal: diferenca,
  };
};

const compararTaxa = (
  atual: number | null,
  anterior: number | null,
): { texto: string; sinal: number } | null => {
  if (atual === null || anterior === null) return null;
  const pontos = Math.round(atual * 100) - Math.round(anterior * 100);
  if (pontos === 0) return { texto: `Igual ao período anterior`, sinal: 0 };
  return {
    texto: `${Math.abs(pontos)} ${Math.abs(pontos) === 1 ? "ponto" : "pontos"} ${pontos > 0 ? "acima" : "abaixo"} do período anterior`,
    sinal: pontos,
  };
};

function LinhaAbandono({
  aula,
  nome,
}: {
  aula: AulaAbandono;
  nome: AulaNomeada;
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-4 md:grid-cols-[minmax(0,1fr)_12rem_7rem] md:gap-6">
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
        className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto"
      />
      <p className="flex flex-col items-end text-right">
        <span className="text-titulo-3 tabular-nums">
          {porcentagem(aula.taxaAbandono)}
        </span>
        <span className="text-sm whitespace-nowrap text-muted-foreground">
          {aula.abandonaram} de {aula.iniciaram}
        </span>
      </p>
    </li>
  );
}

function AulasComMaisAbandono({
  aulas: todasAsAulas,
  nomesDasAulas,
}: {
  aulas: readonly AulaAbandono[];
  nomesDasAulas: NomesDasAulas;
}) {
  const [todas, setTodas] = useState(false);
  // Uma aula em que ninguém parou não diz nada sobre onde as pessoas param.
  const aulas = todasAsAulas.filter((aula) => aula.abandonaram > 0);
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
      <div className="flex items-center gap-1">
        <h2 className="text-titulo-3">Aulas com mais abandono</h2>
        <Definicao sobre="aulas com mais abandono">
          Para cada aula: pessoas que a iniciaram e não a concluíram nem
          iniciaram uma aula seguinte do mesmo curso, divididas pelas pessoas
          que a iniciaram. Só entram aulas iniciadas por{" "}
          {minimoPessoasNoDashboardDaEmpresa} pessoas ou mais.
        </Definicao>
      </div>
      <p className="text-sm text-muted-foreground">
        Onde as pessoas param no meio do caminho.
      </p>
      {falha !== null ? (
        <p
          role="alert"
          className="mt-4 rounded-quadro bg-amarelo px-4 py-3 font-bold"
        >
          {falha}
        </p>
      ) : aulas.length === 0 ? (
        <p className="pt-4 text-muted-foreground">
          {todasAsAulas.length === 0
            ? `Nenhuma aula foi iniciada por ${minimoPessoasNoDashboardDaEmpresa} pessoas ou mais neste recorte.`
            : "Ninguém parou no meio de uma aula neste recorte."}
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
              <Button
                variant="ghost"
                size="sm"
                className="-ml-3"
                onClick={() => setTodas(!todas)}
              >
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
  const aconteceu = Date.parse(evento.inicio) <= Date.now();
  return (
    <li className="grid grid-cols-2 gap-x-4 gap-y-2 py-4 md:grid-cols-[minmax(0,1fr)_9rem_9rem] md:items-center md:gap-6">
      <div className="col-span-2 min-w-0 md:col-span-1">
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
        </p>
      </div>
      <p className="flex flex-col md:items-end md:text-right">
        <span className="text-titulo-3 tabular-nums">
          {numero.format(presenca.inscritos)}
        </span>
        <span className="text-sm text-muted-foreground">
          {presenca.inscritos === 1 ? "inscrito" : "inscritos"}
        </span>
      </p>
      {/* Presença só existe depois do encontro. */}
      {aconteceu ? (
        <p className="flex flex-col md:items-end md:text-right">
          <span className="text-titulo-3 tabular-nums">
            {numero.format(presenca.presentes)}
          </span>
          <span className="text-sm text-muted-foreground">
            {presenca.presentes === 1 ? "presente" : "presentes"}
          </span>
        </p>
      ) : (
        <p className="flex flex-col md:items-end md:text-right">
          <span className="text-titulo-3 text-muted-foreground">Em breve</span>
          <span className="text-sm text-muted-foreground">
            ainda vai acontecer
          </span>
        </p>
      )}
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
      <div className="flex items-center gap-1">
        <h2 className="text-titulo-3">Encontros ao vivo</h2>
        <Definicao sobre="inscritos e presentes">
          Pessoas da empresa com inscrição confirmada no período e pessoas com
          presença registrada no período, contadas separadamente para cada
          evento. Só entram eventos com {minimoPessoasNoDashboardDaEmpresa}{" "}
          pessoas ou mais.
        </Definicao>
      </div>
      <p className="text-sm text-muted-foreground">
        Inscritos e presentes em cada encontro.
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
        <p className="pt-4 text-muted-foreground">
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
  const dados = Route.useLoaderData();
  const navegar = Route.useNavigate();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  const {
    recorte,
    jornadaEscolhida,
    intervalo,
    dashboard,
    dashboardAnterior,
    jornadas,
    nomesDasAulas,
    eventos,
  } = dados;

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <CabecalhoPainel
        titulo="Dashboard"
        descricao={`${formatarDataCurta(intervalo.inicio)} a ${formatarDataCurta(intervalo.fim)} · ${
          jornadaEscolhida === null
            ? "todas as jornadas"
            : `jornada ${jornadaEscolhida.nome}`
        }`}
      />

      <FiltrosDoPainel
        recorte={recorte}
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
          definicao="Matrículas em cursos criadas no período. O gráfico mostra as matrículas por semana; uma semana com menos de 5 pessoas se junta às seguintes, para ninguém ser identificado."
          comparacao={compararMatriculas(
            dashboard.matriculas,
            dashboardAnterior.matriculas,
          )}
          grafico={
            <GraficoSerie
              serie={dashboard.serieMatriculas}
              descrever={(ponto) =>
                `${plural(ponto.valor, "matrícula", "matrículas")} de ${formatarDataCurta(ponto.inicio)} a ${formatarDataCurta(ponto.fim)}`
              }
            />
          }
        />
        <Indicador
          titulo="Taxa de conclusão"
          valor={
            dashboard.taxaConclusao === null
              ? null
              : porcentagem(dashboard.taxaConclusao)
          }
          definicao="Pessoas matriculadas no período que concluíram ao menos um curso, divididas pelas pessoas matriculadas no período. O gráfico mostra quantas pessoas concluíram um curso por semana; uma semana com menos de 5 pessoas se junta às seguintes."
          comparacao={compararTaxa(
            dashboard.taxaConclusao,
            dashboardAnterior.taxaConclusao,
          )}
          grafico={
            <GraficoSerie
              serie={dashboard.serieConclusoes}
              descrever={(ponto) =>
                `${plural(ponto.valor, "pessoa concluiu", "pessoas concluíram")} um curso de ${formatarDataCurta(ponto.inicio)} a ${formatarDataCurta(ponto.fim)}`
              }
            />
          }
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
