import { createFileRoute } from "@tanstack/react-router";

import { CabecalhoTela } from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { Card } from "@/componentes/ui/card";
import { plural } from "@/lib/formato";

export const Route = createFileRoute("/plataforma/empresas")({
  loader: ({ context: { cliente } }) => cliente.empresas.listar(),
  head: () => ({ meta: [{ title: "Empresas · Plataforma · Trilhas" }] }),
  component: TelaEmpresas,
});

function TelaEmpresas() {
  const empresas = Route.useLoaderData();
  return (
    <div className="flex flex-col gap-8">
      <CabecalhoTela titulo="Empresas">
        As empresas clientes, o pacote de conteúdo de cada uma e por quanto
        tempo as conversas do tutor ficam guardadas.
      </CabecalhoTela>
      {empresas.length === 0 ? (
        <EstadoVazio titulo="Nenhuma empresa cadastrada" nivel="h2">
          As empresas clientes aparecem aqui.
        </EstadoVazio>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {empresas.map((empresa) => (
            <Card asChild key={empresa.id}>
              <li>
                <h2 className="text-titulo-3">{empresa.nome}</h2>
                <dl className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1">
                    <dt className="text-sm font-bold text-muted-foreground">
                      Pacote
                    </dt>
                    <dd className="font-bold">
                      {plural(
                        empresa.pacote.jornadas.length,
                        "jornada inteira",
                        "jornadas inteiras",
                      )}
                      <br />
                      {plural(
                        empresa.pacote.cursos.length,
                        "curso avulso",
                        "cursos avulsos",
                      )}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-1">
                    <dt className="text-sm font-bold text-muted-foreground">
                      Conversas do tutor
                    </dt>
                    <dd className="font-bold">
                      Guardadas por{" "}
                      {plural(
                        empresa.retencao.conversasTutorDias,
                        "dia",
                        "dias",
                      )}
                    </dd>
                  </div>
                </dl>
              </li>
            </Card>
          ))}
        </ul>
      )}
    </div>
  );
}
