import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";

import type {
  ClienteContrato,
  SituacaoIndexacaoAula,
  VersaoAulaPublicadaRef,
} from "@mind/contrato";

import { Badge } from "@/componentes/ui/badge";
import { comPrazo } from "@/lib/prazo";

type Leitura =
  | {
      referencia: VersaoAulaPublicadaRef;
      fase: "lida";
      situacao: SituacaoIndexacaoAula["situacao"];
    }
  | { referencia: VersaoAulaPublicadaRef; fase: "falhou"; erro: Error };

export function IndexacaoNoTutor({
  cliente,
  referencia,
}: {
  cliente: ClienteContrato;
  referencia: VersaoAulaPublicadaRef | null;
}) {
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const aulaId = referencia === null ? null : referencia.aulaId;
  const versaoId = referencia === null ? null : referencia.versaoId;

  useEffect(() => {
    if (aulaId === null || versaoId === null) return;
    let ativa = true;
    const atual = { aulaId, versaoId };
    void comPrazo(
      120_000,
      "Prazo de leitura da situação no tutor excedido",
      (signal) => cliente.tutor.situacaoIndexacaoAula(atual, { signal }),
    ).then(
      ({ situacao }) => {
        if (ativa) setLeitura({ referencia: atual, fase: "lida", situacao });
      },
      (erro) => {
        if (!(erro instanceof Error)) throw erro;
        if (ativa) setLeitura({ referencia: atual, fase: "falhou", erro });
      },
    );
    return () => {
      ativa = false;
    };
  }, [cliente, aulaId, versaoId]);

  const leituraAtual =
    leitura !== null &&
    leitura.referencia.aulaId === aulaId &&
    leitura.referencia.versaoId === versaoId
      ? leitura
      : null;

  return (
    <section
      aria-labelledby="indexacao-tutor"
      className="flex flex-col gap-2 rounded-quadro bg-card p-5"
    >
      <h2 id="indexacao-tutor" className="text-titulo-3">
        No tutor
      </h2>
      {referencia === null ? null : (
        <p className="text-sm">
          Versão consultada: {referencia.versaoId}. A referência foi obtida ao
          abrir a aula ou confirmar a publicação.
        </p>
      )}
      <div role="status" className="flex flex-wrap items-center gap-3 text-sm">
        {referencia === null ? (
          <>
            <Badge variant="outline">Sem versão publicada</Badge>
            <span>O tutor usa aulas publicadas.</span>
          </>
        ) : leituraAtual === null ? (
          <>
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            <span>Perguntando ao tutor</span>
          </>
        ) : leituraAtual.fase === "falhou" ? (
          <span className="font-bold text-destructive">
            Não conseguimos ler a situação no tutor: {leituraAtual.erro.message}
          </span>
        ) : (
          <>
            <Badge
              variant={
                leituraAtual.situacao === "indexada" ? "sucesso" : "aviso"
              }
            >
              {leituraAtual.situacao === "indexada"
                ? "Indexada"
                : "Não confirmada"}
            </Badge>
            <span>
              {leituraAtual.situacao === "indexada"
                ? "O tutor confirmou a indexação desta versão publicada."
                : "O tutor ainda não confirmou a indexação desta versão publicada."}
            </span>
          </>
        )}
      </div>
    </section>
  );
}
