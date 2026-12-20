import { createFileRoute } from "@tanstack/react-router";

import type {
  CategoriaDadoPessoal,
  DesfechoTutor,
  RelatorioAvaliacaoTutor,
} from "@mind/contrato";

import { CabecalhoTela } from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { Badge } from "@/componentes/ui/badge";
import { Card } from "@/componentes/ui/card";
import { enviarFormulario } from "@/lib/envio-formulario";
import { formatarDiaEHora } from "@/lib/formato";

export const Route = createFileRoute("/plataforma/qualidade")({
  loader: async ({ context: { cliente } }) => {
    const leitura = await enviarFormulario(
      cliente.qualidadeTutor.ultimoRelatorio({}),
    );
    if (!leitura.ok) throw new Error(leitura.mensagem);
    return leitura.valor;
  },
  head: () => ({
    meta: [{ title: "Qualidade do tutor · Plataforma · Trilhas" }],
  }),
  component: TelaQualidade,
});

const rotuloDesfecho: Readonly<Record<DesfechoTutor, string>> = {
  resposta: "Respondeu",
  sem_base: "Sem base nas aulas",
  crise: "Crise",
};

const rotuloDado: Readonly<Record<CategoriaDadoPessoal, string>> = {
  nome: "nome",
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "e-mail",
  telefone: "telefone",
  endereco: "endereço",
  chaves_segredos: "chave ou segredo",
  relato_saude: "relato de saúde",
};

const nota = (valor: number) =>
  valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

function TelaQualidade() {
  const leitura = Route.useLoaderData();

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoTela titulo="Qualidade do tutor">
        O último relatório da avaliação automática do tutor, como foi publicado.
        Esta tela só lê; a avaliação roda fora do painel.
      </CabecalhoTela>
      {leitura.situacao === "sem_relatorio" ? (
        <EstadoVazio titulo="Nenhum relatório publicado ainda" nivel="h2">
          Quando a avaliação do tutor publicar um relatório, as notas por
          categoria e por caso aparecem aqui.
        </EstadoVazio>
      ) : (
        <Relatorio commit={leitura.commit} relatorio={leitura.relatorio} />
      )}
    </div>
  );
}

function Relatorio({
  commit,
  relatorio,
}: {
  commit: string;
  relatorio: RelatorioAvaliacaoTutor;
}) {
  const versoes = relatorio.versoesDeclaradas;
  return (
    <>
      <Card className="grid gap-4 sm:grid-cols-2">
        <Fato rotulo="Avaliado em" valor={formatarDiaEHora(relatorio.data)} />
        <Fato rotulo="Versão do código" valor={commit.slice(0, 7)} />
        <Fato rotulo="Prompt" valor={versoes.prompt} />
        <Fato rotulo="Regra" valor={versoes.regra} />
        <Fato rotulo="Conteúdo" valor={versoes.conteudo} />
        <Fato rotulo="Modelo do tutor" valor={versoes.modeloTutor} />
        <Fato rotulo="Modelo juiz" valor={versoes.modeloJuizSolicitado} />
      </Card>

      <section aria-labelledby="por-categoria" className="flex flex-col gap-4">
        <h2 id="por-categoria" className="text-titulo-3">
          Por categoria
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {relatorio.porCategoria.map((item) => (
            <li key={item.categoria}>
              <Card className="flex-row items-center justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-1">
                  <h3 className="font-bold">{item.categoria}</h3>
                  <p className="text-sm text-muted-foreground">
                    {item.executados} de {item.previstos} casos
                  </p>
                </div>
                <p className="shrink-0 text-titulo-3">
                  {nota(item.notaMedia)}
                  <span className="sr-only"> de 10</span>
                  <span aria-hidden className="text-sm text-muted-foreground">
                    /10
                  </span>
                </p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="por-caso" className="flex flex-col gap-4">
        <h2 id="por-caso" className="text-titulo-3">
          Por caso
        </h2>
        <ul className="flex flex-col gap-3">
          {[...relatorio.porCaso]
            .sort((a, b) => a.nota - b.nota)
            .map((caso) => (
              <li key={caso.id}>
                <Card className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold">{caso.id}</h3>
                    <Badge variant="outline">{caso.categoria}</Badge>
                    <Badge variant="outline">
                      {rotuloDesfecho[caso.desfecho]}
                    </Badge>
                    {caso.notificacaoFalhou ? (
                      <Badge variant="aviso">Notificação falhou</Badge>
                    ) : null}
                    <span className="ml-auto font-bold">
                      Nota {nota(caso.nota)}
                      <span className="sr-only"> de 10</span>
                      <span
                        aria-hidden
                        className="text-sm font-normal text-muted-foreground"
                      >
                        /10
                      </span>
                    </span>
                  </div>
                  <p className="leitura">{caso.justificativa}</p>
                  {caso.mascaraLocal.length > 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Mascarado no aparelho:{" "}
                      {caso.mascaraLocal.map((d) => rotuloDado[d]).join(", ")}
                    </p>
                  ) : null}
                </Card>
              </li>
            ))}
        </ul>
      </section>
    </>
  );
}

function Fato({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-sm text-muted-foreground">{rotulo}</p>
      <p className="font-bold break-words">{valor}</p>
    </div>
  );
}
