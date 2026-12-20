import { useRef, useState, type FormEvent } from "react";
import { createFileRoute, useBlocker } from "@tanstack/react-router";

import {
  modalidadeEventoSchema,
  type Empresa,
  type EventoAoVivoResumo,
  type Jornada,
  type ModalidadeEvento,
} from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { formatarDiaEHora } from "@/lib/formato";
import { comPrazo } from "@/lib/prazo";

export const Route = createFileRoute("/plataforma/eventos")({
  loader: async ({ context: { cliente } }) => {
    const [empresas, jornadas] = await Promise.all([
      comPrazo(120_000, "Prazo da lista de empresas excedido", (signal) =>
        cliente.empresas.listar(undefined, { signal }),
      ),
      comPrazo(120_000, "Prazo da lista de jornadas excedido", (signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
    ]);
    return { empresas, jornadas };
  },
  component: Eventos,
});

function Eventos() {
  const { empresas, jornadas } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [jornada, setJornada] = useState<Jornada | null>(null);
  const [agenda, setAgenda] = useState<readonly EventoAoVivoResumo[]>([]);
  const [titulo, setTitulo] = useState("");
  const [inicio, setInicio] = useState("");
  const [duracao, setDuracao] = useState("");
  const [modalidade, setModalidade] = useState<ModalidadeEvento>("online");
  const [local, setLocal] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Error | null>(null);
  const [mensagem, setMensagem] = useState("");
  const emOperacao = useRef(false);
  useBlocker({
    shouldBlockFn: () => ocupado,
    enableBeforeUnload: ocupado,
  });

  async function selecionar(alvo: Empresa) {
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    try {
      const eventos = await comPrazo(
        120_000,
        "Prazo da agenda excedido",
        (signal) =>
          cliente.eventosAoVivo.agenda({ empresaId: alvo.id }, { signal }),
      );
      setEmpresa(alvo);
      setAgenda(eventos);
      setMensagem("");
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      emOperacao.current = false;
      setOcupado(false);
    }
  }

  async function criar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (emOperacao.current || empresa === null || jornada === null) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    try {
      const evento = await comPrazo(
        120_000,
        "Prazo de criação excedido; confira a agenda antes de repetir",
        (signal) =>
          cliente.eventosAoVivo.criarEvento(
            {
              empresaId: empresa.id,
              jornadaId: jornada.id,
              titulo,
              inicio: new Date(inicio).toISOString(),
              duracaoMinutos: Number(duracao),
              modalidade,
              local,
            },
            { signal },
          ),
      );
      setAgenda((atual) => [...atual, evento]);
      setTitulo("");
      setInicio("");
      setDuracao("");
      setLocal("");
      setMensagem(`Evento ${evento.titulo} criado para ${empresa.nome}.`);
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      emOperacao.current = false;
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-titulo-2">Eventos</h1>
      <Label htmlFor="empresa-eventos">Empresa</Label>
      <select
        id="empresa-eventos"
        disabled={ocupado}
        value={empresa === null ? "" : empresa.id}
        onChange={(e) => {
          const alvo = empresas.find((item) => item.id === e.target.value);
          if (alvo !== undefined) void selecionar(alvo);
        }}
      >
        <option value="">Escolha a empresa</option>
        {empresas.map((item) => (
          <option key={item.id} value={item.id}>
            {item.nome}
          </option>
        ))}
      </select>
      {erro === null ? null : <p role="alert">{erro.message}</p>}
      {mensagem === "" ? null : <p role="status">{mensagem}</p>}
      {empresa === null ? null : (
        <>
          <section className="flex flex-col gap-4">
            <h2 className="text-titulo-3">Agenda de {empresa.nome}</h2>
            {agenda.length === 0 ? <p>Nenhum evento na agenda.</p> : null}
            {agenda.map((evento) => (
              <Card key={evento.id}>
                <h3 className="font-bold">{evento.titulo}</h3>
                <p>
                  {formatarDiaEHora(evento.inicio)} · {evento.local}
                </p>
              </Card>
            ))}
          </section>
          <Card>
            <h2 className="text-titulo-3">Criar evento</h2>
            <form onSubmit={(e) => void criar(e)}>
              <fieldset disabled={ocupado} className="flex flex-col gap-4">
                <Label htmlFor="evento-titulo">Título</Label>
                <Input
                  id="evento-titulo"
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                />
                <Label htmlFor="evento-jornada">Jornada</Label>
                <select
                  id="evento-jornada"
                  required
                  value={jornada === null ? "" : jornada.id}
                  onChange={(e) => {
                    const alvo = jornadas.find(
                      (item) => item.id === e.target.value,
                    );
                    if (alvo !== undefined) setJornada(alvo);
                  }}
                >
                  <option value="">Escolha a jornada</option>
                  {jornadas.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nome}
                    </option>
                  ))}
                </select>
                <Label htmlFor="evento-inicio">Início</Label>
                <Input
                  id="evento-inicio"
                  type="datetime-local"
                  required
                  value={inicio}
                  onChange={(e) => setInicio(e.target.value)}
                />
                <Label htmlFor="evento-duracao">Duração em minutos</Label>
                <Input
                  id="evento-duracao"
                  type="number"
                  min="1"
                  required
                  value={duracao}
                  onChange={(e) => setDuracao(e.target.value)}
                />
                <Label htmlFor="evento-modalidade">Modalidade</Label>
                <select
                  id="evento-modalidade"
                  value={modalidade}
                  onChange={(e) =>
                    setModalidade(modalidadeEventoSchema.parse(e.target.value))
                  }
                >
                  <option value="online">Online</option>
                  <option value="presencial">Presencial</option>
                  <option value="hibrido">Híbrido</option>
                </select>
                <Label htmlFor="evento-local">Local</Label>
                <Input
                  id="evento-local"
                  required
                  value={local}
                  onChange={(e) => setLocal(e.target.value)}
                />
                <Button type="submit">Criar evento</Button>
              </fieldset>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
