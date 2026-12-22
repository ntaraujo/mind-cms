import {
  Link,
  createFileRoute,
  useCanGoBack,
  useRouter,
} from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { buttonVariants } from "@/componentes/ui/button";
import { comPrazo } from "@/lib/prazo";
import { cn } from "@/lib/utils";

import { TelaErro } from "@/componentes/estados";
import { PainelTutor } from "@/componentes/tutor";
import { chamar } from "@/contrato/erros";
import { EsqueletoTutor } from "@/componentes/esqueletos";

export const Route = createFileRoute("/_aluno/tutor")({
  loader: async ({ context: { cliente } }) => {
    // A conversa mais recente continua; as outras seguem até o prazo de guarda.
    const historico = await chamar(
      comPrazo(30_000, "Prazo esgotado ao abrir a conversa", (signal) =>
        cliente.tutor.historico({ limite: 1, cursor: null }, { signal }),
      ),
    );
    // A falha da leitura chega à tela como valor, com a causa.
    if (!historico.ok) return { ok: false, erro: historico.erro } as const;
    const [ultima] = historico.valor.itens;
    return {
      ok: true,
      conversa: ultima === undefined ? null : ultima,
    } as const;
  },
  head: () => ({ meta: [{ title: "Tutor · Trilhas" }] }),
  pendingComponent: EsqueletoTutor,
  component: TelaTutor,
});

/**
 * No celular, a tela cheia não tem o topo do app: a seta volta para onde a
 * pessoa estava ou, se ela chegou direto aqui, para o Início.
 */
function Voltar() {
  const router = useRouter();
  const podeVoltar = useCanGoBack();
  const classe = cn(
    buttonVariants({ variant: "ghost", size: "icon" }),
    "-ml-2 shrink-0",
  );
  return podeVoltar ? (
    <button
      type="button"
      onClick={() => router.history.back()}
      aria-label="Voltar"
      className={classe}
    >
      <ArrowLeft aria-hidden />
    </button>
  ) : (
    <Link to="/inicio" aria-label="Voltar ao Início" className={classe}>
      <ArrowLeft aria-hidden />
    </Link>
  );
}

function TelaTutor() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <Tutor conversa={dados.conversa} />;
}

function Tutor({
  conversa,
}: {
  conversa: Extract<
    (typeof Route)["types"]["loaderData"],
    { ok: true }
  >["conversa"];
}) {
  const { cliente } = Route.useRouteContext();
  // A conversa ocupa a altura da tela e rola por dentro, como num chat. No
  // celular é tela cheia, com a caixa de texto colada no fim da tela.
  return (
    <div className="flex h-dvh flex-col px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] md:h-[calc(100dvh-6rem)] md:p-0">
      <PainelTutor
        cliente={cliente}
        aulaId={null}
        conversaInicial={conversa}
        largura="pagina"
        cabecalho={
          <header className="flex items-center gap-2 md:flex-col md:items-start md:gap-1">
            <div className="md:hidden">
              <Voltar />
            </div>
            <h1 className="text-lg font-black tracking-[-0.02em] md:text-titulo-2">
              Tutor<span className="text-coral">.</span>
            </h1>
            <p className="hidden text-sm text-muted-foreground md:block">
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
