import { createFileRoute } from "@tanstack/react-router";

import { CabecalhoPainel, Definicao } from "@/componentes/cabecalho-painel";
import { minimoRespondentesBemEstar } from "@mind/contrato";

import { TelaErro } from "@/componentes/estados";
import { FiltrosDoPainel } from "@/componentes/filtros-painel";
import { BarraProgresso, corDoPilar } from "@/componentes/pilar";
import { Card } from "@/componentes/ui/card";
import { formatarDataCurta, plural } from "@/lib/formato";
import { rotuloDoPilar } from "@/lib/painel";
import {
  intervaloDoPeriodo,
  lerRecorte,
  recorteDoEndereco,
} from "@/lib/periodo-painel";
import { cn } from "@/lib/utils";
import { resultadoDe } from "@/lib/operacao-tela";

export const Route = createFileRoute("/admin/bem-estar")({
  validateSearch: recorteDoEndereco,
  loaderDeps: ({ search }) => lerRecorte(search),
  loader: async ({ context: { cliente }, deps }) => {
    if (!deps.valido)
      return { ok: false, erro: new Error(deps.motivo) } as const;
    const intervalo = intervaloDoPeriodo(deps.periodo, new Date());
    // A falha de qualquer leitura chega à tela como valor, com a causa.
    const leitura = await resultadoDe(() =>
      Promise.all([
        cliente.bemEstar.agregados({
          ...intervalo,
          jornadaId: deps.jornada === "todas" ? null : deps.jornada,
        }),
        cliente.conteudo.catalogo(),
      ]),
    );
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    const [agregados, catalogo] = leitura.valor;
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
      agregados,
      jornadas,
    } as const;
  },
  head: () => ({ meta: [{ title: "Bem-estar · Painel da empresa" }] }),
  component: TelaBemEstar,
});

const media = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function TelaBemEstar() {
  const dados = Route.useLoaderData();
  const navegar = Route.useNavigate();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  const { recorte, jornadaEscolhida, intervalo, agregados, jornadas } = dados;

  const maiorTema = Math.max(1, ...agregados.temas.map((item) => item.pessoas));

  return (
    <div className="flex flex-col gap-8 pt-4 md:pt-6">
      <CabecalhoPainel
        titulo="Bem-estar"
        descricao={`${formatarDataCurta(intervalo.inicio)} a ${formatarDataCurta(intervalo.fim)} · ${
          jornadaEscolhida === null
            ? "todas as jornadas"
            : `jornada ${jornadaEscolhida.nome}`
        } · sempre em grupo, nunca por pessoa`}
      />

      <FiltrosDoPainel
        recorte={recorte}
        jornadas={jornadas}
        aoMudar={(recorte) => void navegar({ search: recorte })}
      />

      <section aria-labelledby="titulo-pulso" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1">
            <h2 id="titulo-pulso" className="text-titulo-3">
              Pulso por pilar
            </h2>
            <Definicao sobre="pulso por pilar">
              Média das respostas mais recentes de cada pessoa no período, nas
              perguntas de cada pilar do check-in. O check-in pergunta sobre os
              três pilares, então os três aparecem mesmo com uma jornada
              escolhida: o filtro escolhe quem entra na conta. Com menos de{" "}
              {minimoRespondentesBemEstar} pessoas, o número fica oculto.
            </Definicao>
          </div>
          <p className="text-sm text-muted-foreground">
            Quanto maior, melhor: a escala vai de discordo totalmente a concordo
            totalmente.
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
                    <p className="flex items-baseline gap-2">
                      <span className="text-numero font-black">
                        {media.format(item.media)}
                      </span>
                      <span className="text-muted-foreground">
                        de {item.escala.maximo}
                      </span>
                    </p>
                    <BarraProgresso
                      fracao={
                        (item.media - item.escala.minimo) /
                        (item.escala.maximo - item.escala.minimo)
                      }
                      pilar={item.pilar}
                      rotulo={`${rotuloDoPilar[item.pilar]}: ${media.format(item.media)} numa escala de ${item.escala.minimo} a ${item.escala.maximo}`}
                    />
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
        <div className="flex items-center gap-1">
          <h2 className="text-titulo-3">Temas das reflexões</h2>
          <Definicao sobre="temas das reflexões">
            Assuntos que aparecem nas respostas abertas, já agrupados sem o
            texto de ninguém. Só entra um tema citado por{" "}
            {minimoRespondentesBemEstar} pessoas ou mais.
          </Definicao>
        </div>
        <p className="text-sm text-muted-foreground">
          Do que as pessoas mais falam nas reflexões.
        </p>
        {agregados.temas.length === 0 ? (
          <p className="pt-2 text-muted-foreground">
            Nenhum tema chegou a {minimoRespondentesBemEstar} pessoas neste
            recorte.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {agregados.temas.map((item) => (
              <li
                key={item.tema}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3 md:grid-cols-[minmax(0,1fr)_12rem_7rem]"
              >
                <span className="font-bold">{item.tema}</span>
                <span
                  aria-hidden
                  className="col-span-2 row-start-2 h-1.5 overflow-hidden rounded-pilula bg-cinza-100 md:col-span-1 md:row-start-auto"
                >
                  <span
                    className="block h-full rounded-pilula bg-foreground"
                    style={{ width: `${(item.pessoas / maiorTema) * 100}%` }}
                  />
                </span>
                <span className="text-right text-sm text-muted-foreground">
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
