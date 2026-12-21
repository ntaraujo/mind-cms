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

interface Parte {
  readonly texto: string;
  readonly tarja: string | null;
}

/** O texto mascarado em pedaços: o que passou e cada tarja, na ordem. */
const partesDoTexto = (texto: string): Parte[] => {
  const partes: Parte[] = [];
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
  return partes;
};

const rotuloDe = (tarja: string) => {
  const rotulo = rotuloDaTarja[tarja];
  if (rotulo === undefined) {
    throw new Error(`Tarja sem rótulo: ${tarja}`);
  }
  return rotulo;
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
  return (
    <p className={cn("whitespace-pre-wrap", className)}>
      {partesDoTexto(texto).map((parte, indice) => {
        if (parte.tarja === null) {
          return <Fragment key={indice}>{parte.texto}</Fragment>;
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
              {rotuloDe(parte.tarja)}
            </span>
          </span>
        );
      })}
    </p>
  );
}

const escaparRegex = (texto: string) =>
  texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Acha, no texto que o aluno digitou, o trecho que cada tarja cobriu. O
 * mascarado é o original com trechos trocados por tarjas, então o que passou
 * aparece igual nos dois, na mesma ordem, e cada tarja ocupa um trecho não
 * vazio entre eles.
 */
const alinharComOriginal = (
  original: string,
  mascarado: string,
): Parte[] | null => {
  const partes = partesDoTexto(mascarado);
  const padrao = new RegExp(
    `^${partes
      .map((parte) =>
        parte.tarja === null ? escaparRegex(parte.texto) : "(.+?)",
      )
      .join("")}$`,
    "s",
  );
  const achado = padrao.exec(original);
  if (achado === null) return null;
  const alinhadas: Parte[] = [];
  let grupo = 1;
  for (const parte of partes) {
    if (parte.tarja === null) {
      alinhadas.push(parte);
      continue;
    }
    const trecho = achado[grupo];
    grupo += 1;
    if (trecho === undefined) return null;
    alinhadas.push({ texto: trecho, tarja: parte.tarja });
  }
  return alinhadas;
};

/** A primeira caneta começa logo depois da bolha surgir; as outras em fila. */
const ATRASO_INICIAL_MS = 350;
const INTERVALO_ENTRE_DADOS_MS = 700;
/** A anotação vem quando a caneta termina de passar (420 ms do tarjar). */
const ATRASO_DA_ANOTACAO_MS = 380;

/**
 * Um dado pessoal riscado à mão: a caneta coral passa por cima do trecho
 * real e o tipo do dado fica anotado acima dele, inclinado como letra de
 * quem revisa. É só desenho: o leitor de tela lê a versão mascarada.
 */
function DadoRiscado({
  texto,
  tarja,
  ordem,
}: {
  texto: string;
  tarja: string;
  ordem: number;
}) {
  const atraso = ATRASO_INICIAL_MS + ordem * INTERVALO_ENTRE_DADOS_MS;
  return (
    <span className="relative inline-block max-w-full leading-snug wrap-anywhere">
      {texto}
      <svg
        viewBox="0 0 100 24"
        preserveAspectRatio="none"
        className="pointer-events-none absolute -inset-x-1 inset-y-0 h-full w-[calc(100%+0.5rem)] -rotate-1 animate-tarjar fill-coral motion-reduce:animate-none"
        style={{ animationDelay: `${atraso}ms` }}
      >
        <path d="M1.5 6.5C14 3.2 27 4.6 41 3.4S71 2.6 86 3.7c5 .4 9.5-.4 12.5.6.9 4.2.3 9.6 1 14.1-12 2.6-25 1.2-38 2.2S33 22 19 20.6C12 20 6 21.4.6 19.8 0 15.4 1.6 10.7 1.5 6.5Z" />
      </svg>
      <span
        className="pointer-events-none absolute bottom-full left-0 mb-0.5 origin-bottom-left -rotate-3 animate-tarjar text-[0.8125rem] leading-none font-bold whitespace-nowrap text-coral motion-reduce:animate-none"
        style={{ animationDelay: `${atraso + ATRASO_DA_ANOTACAO_MS}ms` }}
      >
        {rotuloDe(tarja)}
      </span>
    </span>
  );
}

/**
 * A pergunta como o aluno escreveu, com cada dado pessoal sendo riscado e
 * anotado com o tipo, um depois do outro. A versão mascarada já saiu para o
 * tutor; o original fica só nesta tela. O leitor de tela lê a mascarada.
 */
export function TextoRedigido({
  original,
  mascarado,
  className,
}: {
  original: string;
  mascarado: string;
  className: string;
}) {
  const partes = alinharComOriginal(original, mascarado);
  if (partes === null) {
    return <TextoComTarjas texto={mascarado} className={className} />;
  }
  let ordem = 0;
  return (
    <>
      <p className="sr-only">
        {partes
          .map((parte) =>
            parte.tarja === null
              ? parte.texto
              : `dado protegido: ${rotuloDe(parte.tarja)}`,
          )
          .join("")}
      </p>
      <p
        aria-hidden
        className={cn("whitespace-pre-wrap", className, "leading-[2.6]")}
      >
        {partes.map((parte, indice) => {
          if (parte.tarja === null) {
            return <Fragment key={indice}>{parte.texto}</Fragment>;
          }
          const posicao = ordem;
          ordem += 1;
          return (
            <DadoRiscado
              key={indice}
              texto={parte.texto}
              tarja={parte.tarja}
              ordem={posicao}
            />
          );
        })}
      </p>
    </>
  );
}
