import { createFileRoute } from "@tanstack/react-router";

import { PainelTutor } from "@/componentes/tutor";

export const Route = createFileRoute("/_aluno/tutor")({
  loader: async ({ context: { cliente } }) => {
    const conversas = await cliente.tutor.historico(undefined);
    // A conversa mais recente continua; as outras seguem até o prazo de guarda.
    const [ultima] = conversas;
    return { conversa: ultima === undefined ? null : ultima };
  },
  head: () => ({ meta: [{ title: "Tutor · Trilhas" }] }),
  component: TelaTutor,
});

function TelaTutor() {
  const { conversa } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  return (
    <div className="flex min-h-[calc(100dvh-72px-8rem)] flex-col gap-6 pt-4 md:min-h-[calc(100dvh-72px-4rem)] md:pt-6">
      <header className="flex flex-col gap-2">
        <p className="rotulo">Tutor</p>
        <h1 className="text-titulo-2 md:text-titulo-1">
          Tire dúvidas sobre as aulas<span className="text-coral">.</span>
        </h1>
        <p className="leitura text-muted-foreground">
          As respostas vêm só das aulas do seu pacote e dos documentos de apoio,
          com a fonte de cada parte. O tutor não é terapeuta.
        </p>
      </header>
      <div className="flex max-w-3xl flex-1 flex-col">
        <PainelTutor
          cliente={cliente}
          aulaId={null}
          conversaInicial={conversa}
        />
      </div>
    </div>
  );
}
