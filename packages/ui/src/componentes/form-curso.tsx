import { useId, useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";

import type { DadosCurso, Jornada } from "@mind/contrato";

import { classeSelecao } from "@/componentes/estrutura-plataforma";
import { Button } from "@/componentes/ui/button";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { Textarea } from "@/componentes/ui/textarea";

/**
 * Os dados de um curso, para criar ou editar o rascunho. Devolve a mensagem
 * do servidor quando ele recusa, para a tela mostrar.
 */
export function FormCurso({
  jornadas,
  inicial,
  rotuloEnviar,
  aoEnviar,
}: {
  jornadas: readonly Jornada[];
  inicial: DadosCurso | null;
  rotuloEnviar: string;
  aoEnviar: (dados: DadosCurso) => Promise<string | null>;
}) {
  const id = useId();
  const [jornadaId, setJornadaId] = useState(
    inicial === null ? "" : inicial.jornadaId,
  );
  const [titulo, setTitulo] = useState(inicial === null ? "" : inicial.titulo);
  const [subtitulo, setSubtitulo] = useState(
    inicial === null ? "" : inicial.subtitulo,
  );
  const [duracao, setDuracao] = useState(
    inicial === null ? "" : String(inicial.duracaoMinutos),
  );
  const [descricao, setDescricao] = useState(
    inicial === null ? "" : inicial.descricao,
  );
  const [objetivos, setObjetivos] = useState(
    inicial === null ? "" : inicial.objetivos.join("\n"),
  );
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (enviando) return;
    const jornada = jornadas.find((item) => item.id === jornadaId);
    if (jornada === undefined) {
      setErro("Escolha a jornada do curso.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const falha = await aoEnviar({
      jornadaId: jornada.id,
      titulo: titulo.trim(),
      subtitulo: subtitulo.trim(),
      duracaoMinutos: Number(duracao),
      descricao: descricao.trim(),
      objetivos: objetivos
        .split("\n")
        .map((linha) => linha.trim())
        .filter((linha) => linha.length > 0),
    });
    setEnviando(false);
    setErro(falha);
  };

  return (
    <form
      onSubmit={(evento) => void enviar(evento)}
      className="grid gap-5 md:grid-cols-2"
      noValidate
    >
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor={`${id}-titulo`}>Título</Label>
        <Input
          readOnly={enviando}
          id={`${id}-titulo`}
          required
          value={titulo}
          onChange={(campo) => {
            if (enviando) return;
            setTitulo(campo.target.value);
          }}
        />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor={`${id}-subtitulo`}>Subtítulo</Label>
        <Input
          readOnly={enviando}
          id={`${id}-subtitulo`}
          required
          value={subtitulo}
          onChange={(campo) => {
            if (enviando) return;
            setSubtitulo(campo.target.value);
          }}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-jornada`}>Jornada</Label>
        <select
          id={`${id}-jornada`}
          required
          className={classeSelecao}
          value={jornadaId}
          onChange={(campo) => {
            if (enviando) return;
            setJornadaId(campo.target.value);
          }}
        >
          <option value="" disabled>
            Escolha
          </option>
          {jornadas.map((jornada) => (
            <option key={jornada.id} value={jornada.id}>
              {jornada.nome}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-duracao`}>Duração em minutos</Label>
        <Input
          readOnly={enviando}
          id={`${id}-duracao`}
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          required
          value={duracao}
          onChange={(campo) => {
            if (enviando) return;
            setDuracao(campo.target.value);
          }}
        />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor={`${id}-descricao`}>Descrição</Label>
        <Textarea
          readOnly={enviando}
          id={`${id}-descricao`}
          required
          rows={4}
          value={descricao}
          onChange={(campo) => {
            if (enviando) return;
            setDescricao(campo.target.value);
          }}
        />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor={`${id}-objetivos`}>Objetivos, um por linha</Label>
        <Textarea
          readOnly={enviando}
          id={`${id}-objetivos`}
          required
          rows={4}
          value={objetivos}
          onChange={(campo) => {
            if (enviando) return;
            setObjetivos(campo.target.value);
          }}
        />
      </div>
      <p
        role="alert"
        className="min-h-6 text-sm font-bold text-coral-escuro md:col-span-2"
      >
        {erro}
      </p>
      <div className="md:col-span-2">
        <Button type="submit" aria-disabled={enviando}>
          {enviando ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : null}
          {rotuloEnviar}
        </Button>
      </div>
    </form>
  );
}
