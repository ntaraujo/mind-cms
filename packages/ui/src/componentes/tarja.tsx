import { Fragment } from "react";

import { cn } from "@/lib/utils";

const TARJA = /\[(NOME|CPF|CNPJ|E-MAIL|TELEFONE|ENDEREÇO|CHAVE|SAÚDE)\]/g;

const rotuloDaTarja: Readonly<Record<string, string>> = {
  NOME: "nome",
  CPF: "CPF",
  CNPJ: "CNPJ",
  "E-MAIL": "e-mail",
  TELEFONE: "telefone",
  ENDEREÇO: "endereço",
  CHAVE: "chave ou senha",
  SAÚDE: "dado de saúde",
};

/**
 * O texto como saiu do aparelho, com cada dado pessoal coberto por uma
 * tarja que se desenha sobre ele. Quem usa leitor de tela ouve o tipo.
 */
export function TextoComTarjas({
  texto,
  className,
}: {
  texto: string;
  className: string;
}) {
  const partes: { texto: string; tarja: string | null }[] = [];
  let inicio = 0;
  for (const encontrado of texto.matchAll(TARJA)) {
    const [inteiro, tipo] = encontrado;
    if (tipo === undefined) continue;
    if (encontrado.index > inicio) {
      partes.push({
        texto: texto.slice(inicio, encontrado.index),
        tarja: null,
      });
    }
    partes.push({ texto: inteiro, tarja: tipo });
    inicio = encontrado.index + inteiro.length;
  }
  if (inicio < texto.length) {
    partes.push({ texto: texto.slice(inicio), tarja: null });
  }
  return (
    <p className={cn("whitespace-pre-wrap", className)}>
      {partes.map((parte, indice) => {
        if (parte.tarja === null) {
          return <Fragment key={indice}>{parte.texto}</Fragment>;
        }
        const rotulo = rotuloDaTarja[parte.tarja];
        if (rotulo === undefined) {
          throw new Error(`Tarja sem rótulo: ${parte.tarja}`);
        }
        return (
          <span
            key={indice}
            className="relative mx-0.5 inline-flex h-6 items-center rounded-pilula px-2 align-middle text-xs font-bold tracking-[0.04em] uppercase"
          >
            <span
              aria-hidden
              className="absolute inset-0 animate-tarjar rounded-pilula bg-dark"
            />
            <span className="relative text-light">
              <span className="sr-only">dado protegido: </span>
              {rotulo}
            </span>
          </span>
        );
      })}
    </p>
  );
}
