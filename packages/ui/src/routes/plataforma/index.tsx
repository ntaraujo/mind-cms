import { createFileRoute } from "@tanstack/react-router";

import { Card } from "@/componentes/ui/card";
import { comPrazo } from "@/lib/prazo";

export const Route = createFileRoute("/plataforma/")({
  loader: async ({ context: { cliente } }) => {
    const [cursos, jornadas] = await Promise.all([
      comPrazo(120_000, "Prazo de leitura dos cursos excedido", (signal) =>
        cliente.conteudoGestao.listarCursos(undefined, { signal }),
      ),
      comPrazo(120_000, "Prazo de leitura das jornadas excedido", (signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
    ]);
    return { cursos, jornadas };
  },
  component: Cursos,
});

function Cursos() {
  const { cursos, jornadas } = Route.useLoaderData();
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-titulo-2">Cursos e jornadas</h1>
      {jornadas.map((jornada) => (
        <section key={jornada.id} className="flex flex-col gap-4">
          <h2 className="text-titulo-3">{jornada.nome}</h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {cursos
              .filter((curso) => curso.rascunho.jornadaId === jornada.id)
              .map((curso) => (
                <li key={curso.id}>
                  <Card>
                    <h3 className="font-bold">{curso.rascunho.titulo}</h3>
                    <p>{curso.publicado === null ? "Rascunho" : "Publicado"}</p>
                  </Card>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
