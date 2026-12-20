import { useState } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { ChevronRight, Plus, X } from "lucide-react";

import { CabecalhoTela } from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { FormCurso } from "@/componentes/form-curso";
import { corDoPilar } from "@/componentes/pilar";
import { SeloSituacao } from "@/componentes/situacao-conteudo";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import {
  enviarFormulario,
  motivoDaFalha,
  lerComPrazo,
} from "@/lib/envio-formulario";
import { formatarDuracao } from "@/lib/formato";
import { situacaoConteudo } from "@/lib/situacao-conteudo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/plataforma/cursos/")({
  loader: async ({ context: { cliente } }) => {
    const [jornadas, cursos] = await Promise.all([
      lerComPrazo((signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
      lerComPrazo((signal) =>
        cliente.conteudoGestao.listarCursos(undefined, { signal }),
      ),
    ]);
    return { jornadas, cursos };
  },
  head: () => ({
    meta: [{ title: "Cursos e jornadas · Plataforma · Trilhas" }],
  }),
  component: TelaCursos,
});

function TelaCursos() {
  const { jornadas, cursos } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [criando, setCriando] = useState(false);

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoTela
        titulo="Cursos e jornadas"
        acao={
          criando ? null : (
            <Button onClick={() => setCriando(true)}>
              <Plus aria-hidden />
              Novo curso
            </Button>
          )
        }
      >
        Todo o catálogo, de todas as jornadas. O aluno só vê o que foi publicado
        e está no pacote da empresa dele.
      </CabecalhoTela>

      {criando ? (
        <Card asChild>
          <section aria-labelledby="novo-curso">
            <div className="flex items-center justify-between gap-4">
              <h2 id="novo-curso" className="text-titulo-3">
                Novo curso
              </h2>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Fechar o novo curso"
                onClick={() => setCriando(false)}
              >
                <X aria-hidden />
              </Button>
            </div>
            <FormCurso
              jornadas={jornadas}
              inicial={null}
              rotuloEnviar="Criar rascunho"
              aoEnviar={async (dados) => {
                const resultado = await enviarFormulario((signal) =>
                  cliente.conteudoGestao.criarCurso(dados, { signal }),
                );
                if (!resultado.ok)
                  return motivoDaFalha("criar o curso", resultado);
                await router.navigate({
                  to: "/plataforma/cursos/$cursoId",
                  params: { cursoId: resultado.valor.id },
                });
                return null;
              }}
            />
          </section>
        </Card>
      ) : null}

      {jornadas.length === 0 ? (
        <EstadoVazio titulo="Nenhuma jornada" nivel="h2">
          As jornadas organizam os cursos por pilar.
        </EstadoVazio>
      ) : (
        jornadas.map((jornada) => {
          const daJornada = cursos.filter(
            (curso) => curso.rascunho.jornadaId === jornada.id,
          );
          return (
            <section
              key={jornada.id}
              className="flex flex-col gap-4"
              aria-labelledby={`jornada-${jornada.id}`}
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-redondo",
                    corDoPilar[jornada.pilar].tom16,
                  )}
                >
                  <span
                    className={cn(
                      "size-3 rounded-redondo",
                      corDoPilar[jornada.pilar].preenchimento,
                    )}
                  />
                </span>
                <div className="flex flex-col">
                  <h2 id={`jornada-${jornada.id}`} className="text-titulo-3">
                    {jornada.nome}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {jornada.tema}
                  </p>
                </div>
              </div>
              {daJornada.length === 0 ? (
                <p className="text-muted-foreground">
                  Nenhum curso nesta jornada.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {daJornada.map((curso) => (
                    <li key={curso.id}>
                      <Link
                        to="/plataforma/cursos/$cursoId"
                        params={{ cursoId: curso.id }}
                        className="flex items-center gap-4 rounded-cartao bg-card p-5 transition-colors hover:bg-muted"
                      >
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <h3 className="text-lg font-black">
                            {curso.rascunho.titulo}
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            {curso.rascunho.subtitulo} ·{" "}
                            {formatarDuracao(curso.rascunho.duracaoMinutos)}
                          </p>
                          {/* No celular o selo desce para baixo do título. */}
                          <SeloSituacao
                            className="mt-1 sm:hidden"
                            situacao={situacaoConteudo(
                              curso.rascunho,
                              curso.publicado,
                            )}
                          />
                        </div>
                        <SeloSituacao
                          className="max-sm:hidden"
                          situacao={situacaoConteudo(
                            curso.rascunho,
                            curso.publicado,
                          )}
                        />
                        <ChevronRight aria-hidden className="size-5 shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
