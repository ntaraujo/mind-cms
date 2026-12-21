import type {
  CategoriaDadoPessoal,
  DesfechoTutor,
  LeituraRelatorioTutor,
  RelatorioAvaliacaoTutor,
} from "@mind/contrato";

import { EstadoVazio } from "@/componentes/estados";
import { Badge } from "@/componentes/ui/badge";
import { Card } from "@/componentes/ui/card";
import { formatarDiaEHora } from "@/lib/formato";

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

export function QualidadeTutor({
  leitura,
}: {
  leitura: LeituraRelatorioTutor;
}) {
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-titulo-2">Qualidade do tutor</h1>
      <p>
        O último relatório da avaliação do tutor, publicada no desenvolvimento.
      </p>
      {leitura.situacao === "sem_relatorio" ? (
        <EstadoVazio titulo="Nenhum relatório publicado ainda" nivel="h2">
          Quando a avaliação do tutor publicar um relatório, as notas por
          categoria e por caso aparecem aqui.
        </EstadoVazio>
      ) : (
        <Relatorio relatorio={leitura.relatorio} />
      )}
    </div>
  );
}

function Relatorio({ relatorio }: { relatorio: RelatorioAvaliacaoTutor }) {
  const versoes = relatorio.versoesDeclaradas;
  return (
    <>
      <Card className="grid gap-4 sm:grid-cols-2">
        <Fato rotulo="Avaliado em" valor={formatarDiaEHora(relatorio.data)} />
        <Fato rotulo="Avaliação" valor={relatorio.avaliacao} />
        <Fato rotulo="Prompt" valor={versoes.prompt} />
        <Fato rotulo="Regra" valor={versoes.regra} />
        <Fato rotulo="Conteúdo" valor={versoes.conteudo} />
        <Fato rotulo="Modelo do tutor" valor={versoes.modeloTutor} />
        <Fato rotulo="Modelo juiz" valor={versoes.modeloJuizSolicitado} />
        <Fato rotulo="Evidência do fluxo" valor={relatorio.evidencias.fluxo} />
        <Fato
          rotulo="Evidência de privacidade"
          valor={relatorio.evidencias.privacidade}
        />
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
                    {item.previstos} previstos · {item.observados} observados
                    pelo tutor · {item.julgados} julgados
                  </p>
                </div>
                {item.notaMedia === null ? (
                  <p className="font-bold">Média inconclusiva</p>
                ) : (
                  <p className="shrink-0 text-titulo-3">
                    {nota(item.notaMedia)}
                    <span className="sr-only"> de 10</span>
                    <span aria-hidden className="text-sm text-muted-foreground">
                      /10
                    </span>
                  </p>
                )}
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
            .sort((a, b) => {
              if (a.nota === null) return b.nota === null ? 0 : 1;
              if (b.nota === null) return -1;
              return a.nota - b.nota;
            })
            .map((caso) => (
              <li key={caso.id}>
                <Card className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold">{caso.id}</h3>
                    <Badge variant="outline">{caso.categoria}</Badge>
                    <Badge variant="outline">
                      {caso.resultado === "julgado"
                        ? rotuloDesfecho[caso.desfecho]
                        : caso.resultado === "reprovado_privacidade"
                          ? "Reprovado por privacidade"
                          : "Privacidade inconclusiva"}
                    </Badge>
                    {caso.resultado === "julgado" && caso.notificacaoFalhou ? (
                      <Badge variant="aviso">Notificação falhou</Badge>
                    ) : null}
                    <span className="ml-auto font-bold">
                      {caso.nota === null ? (
                        caso.resultado === "julgado" ? (
                          "Julgamento inconclusivo"
                        ) : (
                          "Sem nota"
                        )
                      ) : (
                        <>
                          Nota {nota(caso.nota)}
                          <span className="sr-only"> de 10</span>
                          <span
                            aria-hidden
                            className="text-sm font-normal text-muted-foreground"
                          >
                            /10
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                  <p className="leitura">{caso.justificativa}</p>
                  {caso.resultado === "julgado" ? (
                    <ol className="list-inside list-decimal text-sm">
                      {caso.criterios.map((criterio, indice) => (
                        <li key={indice}>
                          Critério {indice + 1}:{" "}
                          {caso.criteriosPublicos[indice]} — {criterio.situacao}
                          ; {criterio.motivo.replaceAll("_", " ")}
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  {caso.resultado === "julgado" ? (
                    <div className="text-sm text-muted-foreground">
                      <p>Etapas observadas:</p>
                      <ol className="list-inside list-decimal">
                        {caso.fases.map((fase, indice) => (
                          <li key={indice}>{fase}</li>
                        ))}
                      </ol>
                      <p>Fontes observadas por trecho:</p>
                      <ol className="list-inside list-decimal">
                        {caso.fontesPorTrecho.map((fontes, indice) => (
                          <li key={indice}>
                            Trecho {indice + 1}:{" "}
                            {fontes.length === 0
                              ? "sem fontes"
                              : fontes
                                  .map(
                                    (tipo, numero) => `${numero + 1}: ${tipo}`,
                                  )
                                  .join(", ")}
                          </li>
                        ))}
                      </ol>
                      <p>
                        Desfecho: {rotuloDesfecho[caso.desfecho]}. Máscara
                        local:{" "}
                        {caso.mascaraLocal.length === 0
                          ? "nenhuma categoria identificada"
                          : caso.mascaraLocal
                              .map((dado) => rotuloDado[dado])
                              .join(", ")}
                        .
                      </p>
                      <p>
                        O conteúdo dos trechos e as versões das fontes não estão
                        disponíveis neste relatório.
                      </p>
                    </div>
                  ) : null}
                  {caso.resultado !== "julgado" ? (
                    <p className="text-sm text-muted-foreground">
                      Origem:{" "}
                      {caso.origem === "mascara_local"
                        ? "máscara local"
                        : "retorno do tutor"}
                    </p>
                  ) : (
                    <Fato
                      rotulo="Modelo juiz utilizado"
                      valor={caso.modeloJuiz}
                    />
                  )}
                  {caso.resultado === "julgado" &&
                  caso.mascaraLocal.length > 0 ? (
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
