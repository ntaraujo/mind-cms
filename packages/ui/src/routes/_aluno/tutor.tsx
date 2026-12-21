import { createFileRoute } from "@tanstack/react-router";

import { PainelTutor } from "@/componentes/tutor";
import { EsqueletoTutor } from "@/componentes/esqueletos";

export const Route = createFileRoute("/_aluno/tutor")({
  loader: async ({ context: { cliente } }) => {
    // A conversa mais recente continua; as outras seguem até o prazo de guarda.
    const {
      itens: [ultima],
    } = await cliente.tutor.historico({ limite: 1, cursor: null });
    return { conversa: ultima === undefined ? null : ultima };
  },
  head: () => ({ meta: [{ title: "Tutor · Trilhas" }] }),
  pendingComponent: EsqueletoTutor,
  component: TelaTutor,
});

function TelaTutor() {
  const { conversa } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  // A conversa ocupa a altura da tela e rola por dentro, como num chat.
  return (
    <div className="flex h-[calc(100dvh-72px-8.5rem)] flex-col pt-2 md:h-[calc(100dvh-6rem)] md:pt-0">
      <PainelTutor
        cliente={cliente}
        aulaId={null}
        conversaInicial={conversa}
        largura="pagina"
        cabecalho={
          <header className="flex flex-col gap-1">
            <h1 className="text-titulo-3 md:text-titulo-2">
              Tutor<span className="text-coral">.</span>
            </h1>
            <p className="text-sm text-muted-foreground">
              Respostas só das aulas do seu pacote e dos documentos de apoio,
              com a fonte de cada parte. O tutor não é terapeuta.
            </p>
          </header>
        }
        acoes={null}
      />
    </div>
  );
}
