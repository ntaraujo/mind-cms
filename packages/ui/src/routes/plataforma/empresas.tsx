import { useRef, useState, type FormEvent } from "react";
import { createFileRoute, useBlocker } from "@tanstack/react-router";

import type { Empresa } from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { comPrazo } from "@/lib/prazo";
import { executarNaTela } from "@/lib/operacao-tela";

export const Route = createFileRoute("/plataforma/empresas")({
  loader: async ({ context: { cliente } }) => {
    const [empresas, jornadas, cursos] = await Promise.all([
      comPrazo(120_000, "Prazo da lista de empresas excedido", (signal) =>
        cliente.empresas.listar(undefined, { signal }),
      ),
      comPrazo(120_000, "Prazo da lista de jornadas excedido", (signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
      comPrazo(120_000, "Prazo da lista de cursos excedido", (signal) =>
        cliente.conteudoGestao.listarCursos(undefined, { signal }),
      ),
    ]);
    return { empresas, jornadas, cursos };
  },
  component: Empresas,
});

function Empresas() {
  const {
    empresas: empresasCarregadas,
    jornadas,
    cursos,
  } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const [empresas, setEmpresas] = useState(empresasCarregadas);
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [nome, setNome] = useState("");
  const [dias, setDias] = useState("");
  const [pacote, setPacote] = useState<Empresa["pacote"]>({
    jornadas: [],
    cursos: [],
  });
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Error | null>(null);
  const [mensagem, setMensagem] = useState("");
  const emOperacao = useRef(false);
  const alterado =
    empresa === null
      ? nome !== "" ||
        dias !== "" ||
        pacote.jornadas.length > 0 ||
        pacote.cursos.length > 0
      : dias !== String(empresa.retencao.conversasTutorDias) ||
        JSON.stringify(pacote) !== JSON.stringify(empresa.pacote);
  useBlocker({
    shouldBlockFn: () =>
      ocupado ||
      (alterado && !window.confirm("Descartar as alterações da empresa?")),
    enableBeforeUnload: ocupado || alterado,
  });

  function abrir(alvo: Empresa | null) {
    if (alterado && !window.confirm("Descartar as alterações da empresa?"))
      return;
    setEmpresa(alvo);
    setNome(alvo === null ? "" : alvo.nome);
    setDias(alvo === null ? "" : String(alvo.retencao.conversasTutorDias));
    setPacote(alvo === null ? { jornadas: [], cursos: [] } : alvo.pacote);
    setErro(null);
    setMensagem("");
  }

  async function criar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const criada = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da criação da empresa no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.empresas.criar(
              { nome, pacote, retencao: { conversasTutorDias: Number(dias) } },
              { signal },
            ),
        );
        setEmpresas((atuais) => [...atuais, criada]);
        setEmpresa(null);
        setNome("");
        setDias("");
        setPacote({ jornadas: [], cursos: [] });
        setMensagem(`Empresa ${criada.nome} criada.`);
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        emOperacao.current = false;
        setOcupado(false);
      },
    );
  }

  async function salvar(alvo: Empresa, operacao: "pacote" | "retencao") {
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        let atualizada: Empresa;
        if (operacao === "pacote") {
          const pacoteSalvo = await comPrazo(
            120_000,
            "O navegador não recebeu resposta da alteração do pacote no prazo; o resultado remoto permanece desconhecido.",
            (signal) =>
              cliente.empresas.alterarPacote(
                { empresaId: alvo.id, pacote },
                { signal },
              ),
          );
          atualizada = { ...alvo, pacote: pacoteSalvo };
          setPacote(pacoteSalvo);
        } else {
          const retencaoSalva = await comPrazo(
            120_000,
            "O navegador não recebeu resposta da alteração da retenção no prazo; o resultado remoto permanece desconhecido.",
            (signal) =>
              cliente.empresas.alterarRetencao(
                {
                  empresaId: alvo.id,
                  retencao: { conversasTutorDias: Number(dias) },
                },
                { signal },
              ),
          );
          atualizada = { ...alvo, retencao: retencaoSalva };
          setDias(String(retencaoSalva.conversasTutorDias));
        }
        setEmpresa(atualizada);
        setEmpresas((atuais) =>
          atuais.map((item) => (item.id === atualizada.id ? atualizada : item)),
        );
        setMensagem(
          operacao === "pacote" ? "Pacote alterado." : "Retenção alterada.",
        );
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        emOperacao.current = false;
        setOcupado(false);
      },
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-titulo-2">Empresas</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {empresas.map((item) => (
          <Card key={item.id}>
            <h2 className="font-bold">{item.nome}</h2>
            <p>Retenção: {item.retencao.conversasTutorDias} dias</p>
            <Button
              variant="outline"
              disabled={ocupado}
              onClick={() => abrir(item)}
            >
              Editar pacote e retenção
            </Button>
          </Card>
        ))}
      </div>
      <Card>
        <h2 className="text-titulo-3">
          {empresa === null ? "Nova empresa" : empresa.nome}
        </h2>
        {erro === null ? null : <p role="alert">{erro.message}</p>}
        {mensagem === "" ? null : <p role="status">{mensagem}</p>}
        <form
          className="flex flex-col gap-4"
          onSubmit={(evento) => void criar(evento)}
        >
          <fieldset disabled={ocupado} className="flex flex-col gap-4">
            {empresa === null ? (
              <>
                <Label htmlFor="nome-empresa">Nome</Label>
                <Input
                  id="nome-empresa"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                />
              </>
            ) : null}
            <Label htmlFor="dias-retencao">Retenção de conversas em dias</Label>
            <Input
              id="dias-retencao"
              type="number"
              min="1"
              required
              value={dias}
              onChange={(e) => setDias(e.target.value)}
            />
            <fieldset className="flex flex-col gap-2">
              <legend className="font-bold">Jornadas no pacote</legend>
              {jornadas.map((jornada) => (
                <label key={jornada.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={pacote.jornadas.includes(jornada.id)}
                    onChange={(e) => {
                      const marcado = e.target.checked;
                      setPacote((atual) => ({
                        ...atual,
                        jornadas: marcado
                          ? [...atual.jornadas, jornada.id]
                          : atual.jornadas.filter((id) => id !== jornada.id),
                      }));
                    }}
                  />
                  {jornada.nome}
                </label>
              ))}
            </fieldset>
            <fieldset className="flex flex-col gap-2">
              <legend className="font-bold">Cursos no pacote</legend>
              {cursos.map((curso) => (
                <label key={curso.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={pacote.cursos.includes(curso.id)}
                    onChange={(e) => {
                      const marcado = e.target.checked;
                      setPacote((atual) => ({
                        ...atual,
                        cursos: marcado
                          ? [...atual.cursos, curso.id]
                          : atual.cursos.filter((id) => id !== curso.id),
                      }));
                    }}
                  />
                  {curso.rascunho.titulo}
                </label>
              ))}
            </fieldset>
            {empresa === null ? (
              <Button type="submit">Criar empresa</Button>
            ) : (
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  onClick={() => void salvar(empresa, "pacote")}
                >
                  Salvar pacote
                </Button>
                <Button
                  type="button"
                  onClick={() => void salvar(empresa, "retencao")}
                >
                  Salvar retenção
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => abrir(null)}
                >
                  Nova empresa
                </Button>
              </div>
            )}
          </fieldset>
        </form>
      </Card>
    </div>
  );
}
