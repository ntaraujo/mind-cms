import { useId, useState, type FormEvent, type ReactNode } from "react";
import { FileText, LoaderCircle, Lock } from "lucide-react";

import type {
  AulaId,
  BlocoAula,
  ClienteContrato,
  NoTexto,
  Pilar,
  Reflexao,
  TextoRico,
  Trecho,
} from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import { Card, CardHeader, CardTitle } from "@/componentes/ui/card";
import { Label } from "@/componentes/ui/label";
import { chamar } from "@/contrato/erros";
import { formatarDataLonga } from "@/lib/formato";
import { motivoDe } from "@/lib/operacao-tela";
import { cn } from "@/lib/utils";
import { useFiltroPrivacidade } from "@/privacidade/filtro";
import { corDoPilar } from "./pilar";
import { TextoComTarjas } from "./tarja";

type Bloco<T extends BlocoAula["tipo"]> = Extract<BlocoAula, { tipo: T }>;

function Trechos({ trechos }: { trechos: readonly Trecho[] }) {
  return trechos.map((trecho, indice) => {
    let conteudo: ReactNode = trecho.texto;
    if (trecho.italico) conteudo = <em>{conteudo}</em>;
    if (trecho.negrito) conteudo = <strong>{conteudo}</strong>;
    return <span key={indice}>{conteudo}</span>;
  });
}

function No({ no }: { no: NoTexto }) {
  switch (no.tipo) {
    case "paragrafo":
      return (
        <p>
          <Trechos trechos={no.trechos} />
        </p>
      );
    case "titulo":
      return no.nivel === 2 ? (
        <h3 className="text-titulo-3">
          <Trechos trechos={no.trechos} />
        </h3>
      ) : (
        <h4 className="text-lg font-black">
          <Trechos trechos={no.trechos} />
        </h4>
      );
    case "lista": {
      const itens = no.itens.map((item, indice) => (
        <li key={indice} className="pl-1">
          <Trechos trechos={item} />
        </li>
      ));
      return no.ordenada ? (
        <ol className="flex list-decimal flex-col gap-2 pl-6">{itens}</ol>
      ) : (
        <ul className="flex list-disc flex-col gap-2 pl-6">{itens}</ul>
      );
    }
  }
}

/** O texto rico do editor, nó por nó, na ordem gravada. */
export function TextoRicoAula({
  conteudo,
  className,
}: {
  conteudo: TextoRico;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 text-corpo", className)}>
      {conteudo.map((no, indice) => (
        <No key={indice} no={no} />
      ))}
    </div>
  );
}

export function BlocoTexto({ bloco }: { bloco: Bloco<"texto"> }) {
  return <TextoRicoAula conteudo={bloco.conteudo} className="leitura" />;
}

export function BlocoAplique({
  bloco,
  pilar,
}: {
  bloco: Bloco<"aplique">;
  pilar: Pilar;
}) {
  return (
    <Card className={cn("gap-4 md:p-8", corDoPilar[pilar].tom16)}>
      <CardHeader>
        <p className="rotulo">Aplique isso</p>
        <CardTitle asChild>
          <h3 className="sr-only">Uma ação para esta semana</h3>
        </CardTitle>
      </CardHeader>
      <TextoRicoAula conteudo={bloco.conteudo} />
    </Card>
  );
}

export function BlocoCitacao({ bloco }: { bloco: Bloco<"citacao"> }) {
  return (
    <figure className="leitura flex flex-col gap-2 border-l-4 border-coral pl-5">
      <blockquote className="text-titulo-3">{bloco.texto}</blockquote>
      <figcaption className="text-sm text-muted-foreground">
        {bloco.autoria}
      </figcaption>
    </figure>
  );
}

export function BlocoImagem({ bloco }: { bloco: Bloco<"imagem"> }) {
  const [falha, setFalha] = useState<string | null>(null);
  const leitura = bloco.url;

  return (
    <figure className="flex flex-col gap-2">
      {leitura.situacao === "disponivel" ? (
        <img
          src={leitura.url}
          onError={() => setFalha(leitura.url)}
          alt={bloco.descricao}
          className="w-full rounded-cartao bg-muted"
        />
      ) : (
        <p role="alert">Falha ao emitir a imagem: {leitura.codigo}.</p>
      )}
      {leitura.situacao === "disponivel" && falha === leitura.url ? (
        <p role="alert">Não foi possível carregar a imagem.</p>
      ) : null}
      {bloco.legenda === null ? null : (
        <figcaption className="text-sm text-muted-foreground">
          {bloco.legenda}
        </figcaption>
      )}
    </figure>
  );
}

export function BlocoMaterial({ bloco }: { bloco: Bloco<"material"> }) {
  if (bloco.url.situacao === "falhou") {
    return <p role="alert">Falha ao emitir o material: {bloco.url.codigo}.</p>;
  }
  return (
    <Button variant="outline" asChild className="w-fit">
      <a href={bloco.url.url} target="_blank" rel="noreferrer">
        <FileText aria-hidden />
        {bloco.titulo}
      </a>
    </Button>
  );
}

/**
 * A pergunta da aula e o lugar de responder. A reflexão é privada: vai para
 * o diário do aluno e a empresa nunca lê o texto.
 */
export function BlocoReflita({
  bloco,
  aulaId,
  cliente,
  reflexoes,
  aoEnviar,
}: {
  bloco: Bloco<"reflita">;
  aulaId: AulaId;
  cliente: ClienteContrato;
  reflexoes: readonly Reflexao[];
  aoEnviar: (reflexao: Reflexao) => void;
}) {
  const idCampo = useId();
  const idAjuda = useId();
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const { estado, proteger, tentarDeNovo } = useFiltroPrivacidade();

  const enviar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (texto.trim() === "") {
      setErro("Escreva algo antes de guardar.");
      return;
    }
    setEnviando(true);
    setErro(null);
    // A reflexão passa pelo filtro do aparelho antes de sair dele; sem o
    // filtro, nada é enviado.
    const protegido = await proteger(texto.trim());
    if (!protegido.ok) {
      setEnviando(false);
      setErro(
        `Não conseguimos cobrir os dados pessoais do texto, então nada foi enviado: ${motivoDe(protegido.falha)}`,
      );
      return;
    }
    const resultado = await chamar(
      cliente.progresso.enviarReflexao({
        aulaId,
        texto: protegido.valor.texto,
      }),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(`Não conseguimos guardar: ${resultado.mensagem}`);
      return;
    }
    setTexto("");
    aoEnviar(resultado.valor);
  };

  return (
    <Card className="superficie-escura gap-5 bg-dark text-light md:p-10">
      <p className="text-sm font-bold tracking-[0.04em] text-coral uppercase">
        Pergunta para refletir
      </p>
      <h3 className="max-w-[34ch] text-titulo-3 md:text-titulo-2">
        {bloco.pergunta}
      </h3>
      {reflexoes.length === 0 ? null : (
        <ul className="flex flex-col gap-3">
          {reflexoes.map((reflexao) => (
            <li
              key={reflexao.id}
              className="flex flex-col gap-1 rounded-quadro bg-cinza-300 p-4"
            >
              <span className="text-sm text-cinza-100">
                Você escreveu em {formatarDataLonga(reflexao.enviadaEm)}
              </span>
              <TextoComTarjas className="text-corpo" texto={reflexao.texto} />
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={enviar} noValidate className="flex flex-col gap-3">
        <Label htmlFor={idCampo} className="text-light">
          {reflexoes.length === 0 ? "Sua reflexão" : "Escrever de novo"}
        </Label>
        <textarea
          id={idCampo}
          disabled={enviando}
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
          rows={4}
          maxLength={4000}
          aria-describedby={idAjuda}
          aria-invalid={erro !== null}
          className="min-h-28 w-full rounded-quadro border border-cinza-200 bg-cinza-300 px-4 py-3 text-corpo text-light placeholder:text-cinza-100"
          placeholder="Sem pressa e sem resposta certa."
        />
        <p
          id={idAjuda}
          className="inline-flex items-center gap-2 text-sm text-cinza-100"
        >
          <Lock aria-hidden className="size-4" />
          Privado. Vai para o seu diário; a sua empresa nunca lê o texto.
        </p>
        <p role="alert" className="min-h-5 text-sm font-bold text-coral">
          {estado.fase === "falhou" ? estado.motivo : erro}
        </p>
        {estado.fase === "falhou" ? (
          <Button
            type="button"
            variant="outline"
            onClick={tentarDeNovo}
            className="w-full sm:w-fit"
          >
            Preparar o filtro de novo
          </Button>
        ) : null}
        <Button
          type="submit"
          variant="secondary"
          disabled={enviando || estado.fase === "falhou"}
          className="w-full sm:w-fit"
        >
          {enviando ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : null}
          Guardar no diário
        </Button>
      </form>
    </Card>
  );
}
