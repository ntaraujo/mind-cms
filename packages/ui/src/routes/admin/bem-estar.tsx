import { createFileRoute } from "@tanstack/react-router";

import { minimoRespondentesBemEstar } from "@mind/contrato";

import { FiltrosDoPainel } from "@/componentes/filtros-painel";
import { corDoPilar } from "@/componentes/pilar";
import { Card } from "@/componentes/ui/card";
import { formatarDataLonga, plural } from "@/lib/formato";
import { rotuloDoPilar } from "@/lib/painel";
import { intervaloDoPeriodo, lerRecorte } from "@/lib/periodo-painel";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/bem-estar")({
  validateSearch: lerRecorte,
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { cliente }, deps }) => {
    const intervalo = intervaloDoPeriodo(deps.periodo, new Date());
    const [agregados, catalogo] = await Promise.all([
      cliente.bemEstar.agregados({
        ...intervalo,
        jornadaId: deps.jornada === "todas" ? null : deps.jornada,
      }),
      cliente.conteudo.catalogo(),
    ]);
    return {
      intervalo,
      agregados,
      jornadas: catalogo.jornadas.map(({ jornada }) => jornada),
    };
  },
  head: () => ({ meta: [{ title: "Bem-estar · Painel da empresa" }] }),
  component: TelaBemEstar,
});

const media = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function TelaBemEstar() {
  const { intervalo, agregados, jornadas } = Route.useLoaderData();
  const { periodo, jornada } = Route.useSearch();
  const navegar = Route.useNavigate();
  const jornadaEscolhida =
    jornada === "todas" ? null : jornadas.find((item) => item.id === jornada);
  if (jornadaEscolhida === undefined) {
    throw new Error(`A jornada ${jornada} não faz parte do pacote da empresa`);
  }

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <header className="flex flex-col gap-3">
        <p className="rotulo">Equipe</p>
        <h1 className="text-titulo-2 md:text-titulo-1">Bem-estar</h1>
        <p className="leitura text-muted-foreground">
          O pulso das turmas, sempre em grupo: nenhuma resposta individual
          aparece aqui, e um grupo com menos de {minimoRespondentesBemEstar}{" "}
          pessoas fica oculto. De {formatarDataLonga(intervalo.inicio)} a{" "}
          {formatarDataLonga(intervalo.fim)} ·{" "}
          {jornadaEscolhida === null
            ? "todas as jornadas do pacote"
            : `jornada ${jornadaEscolhida.nome}`}
          .
        </p>
      </header>

      <FiltrosDoPainel
        recorte={{ periodo, jornada }}
        jornadas={jornadas}
        aoMudar={(recorte) => void navegar({ search: recorte })}
      />

      <section aria-labelledby="titulo-pulso" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="titulo-pulso" className="text-titulo-3">
            Pulso por pilar
          </h2>
          <p className="leitura text-sm text-muted-foreground">
            Média das respostas mais recentes de cada pessoa no período, nas
            perguntas de cada pilar do check-in.
          </p>
        </div>
        <ul className="grid gap-4 md:grid-cols-3">
          {agregados.pulso.map((item) => (
            <li key={item.pilar}>
              <Card className="h-full gap-3 p-6">
                <p className="flex items-center gap-2 font-bold">
                  <span
                    aria-hidden
                    className={cn(
                      "size-3 rounded-redondo",
                      corDoPilar[item.pilar].preenchimento,
                    )}
                  />
                  {rotuloDoPilar[item.pilar]}
                </p>
                {item.media === null ? (
                  <>
                    <p className="text-titulo-3">Oculto neste recorte</p>
                    <p className="text-sm text-muted-foreground">
                      Menos de {minimoRespondentesBemEstar} pessoas responderam.
                      O número aparece quando o grupo for maior.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-numero font-black">
                      {media.format(item.media)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Média de {plural(item.respondentes, "pessoa", "pessoas")}
                    </p>
                  </>
                )}
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <Card className="gap-3 p-6 md:p-8">
        <h2 className="text-titulo-3">Temas das reflexões</h2>
        <p className="leitura text-sm text-muted-foreground">
          Assuntos que aparecem nas respostas abertas, já agrupados sem o texto
          de ninguém. Só entra um tema citado por {minimoRespondentesBemEstar}{" "}
          pessoas ou mais.
        </p>
        {agregados.temas.length === 0 ? (
          <p className="pt-2 font-bold">
            Nenhum tema chegou a {minimoRespondentesBemEstar} pessoas neste
            recorte.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {agregados.temas.map((item) => (
              <li
                key={item.tema}
                className="flex items-baseline justify-between gap-4 py-3"
              >
                <span className="font-bold">{item.tema}</span>
                <span className="text-sm text-muted-foreground">
                  {plural(item.pessoas, "pessoa", "pessoas")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
