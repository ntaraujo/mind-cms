import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { LoaderCircle, Pencil, Plus, X } from "lucide-react";

import type {
  CursoEditor,
  Empresa,
  Jornada,
  PacoteContratado,
} from "@mind/contrato";

import { CabecalhoTela } from "@/componentes/estrutura-plataforma";
import { corDoPilar, EtiquetaJornada } from "@/componentes/pilar";
import { EstadoVazio } from "@/componentes/estados";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Checkbox } from "@/componentes/ui/checkbox";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import {
  enviarFormulario,
  motivoDaFalha,
  lerComPrazo,
} from "@/lib/envio-formulario";
import { plural } from "@/lib/formato";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/plataforma/empresas")({
  loader: async ({ context: { cliente } }) => {
    const [empresas, jornadas, cursos] = await Promise.all([
      lerComPrazo((signal) => cliente.empresas.listar(undefined, { signal })),
      lerComPrazo((signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
      lerComPrazo((signal) =>
        cliente.conteudoGestao.listarCursos(undefined, { signal }),
      ),
    ]);
    return { empresas, jornadas, cursos };
  },
  head: () => ({ meta: [{ title: "Empresas · Plataforma · Trilhas" }] }),
  component: TelaEmpresas,
});

/**
 * As jornadas inteiras e os cursos avulsos do pacote. Um curso de uma jornada
 * marcada já está no pacote, então a caixa dele fica marcada e travada.
 */
function EscolhaPacote({
  jornadas,
  cursos,
  pacote,
  aoMudar,
}: {
  jornadas: readonly Jornada[];
  cursos: readonly CursoEditor[];
  pacote: PacoteContratado;
  aoMudar: (pacote: PacoteContratado) => void;
}) {
  const id = useId();
  const alternar = <T,>(lista: readonly T[], item: T, marcado: boolean) =>
    marcado ? [...lista, item] : lista.filter((atual) => atual !== item);

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2 font-bold">Pacote de conteúdo</legend>
      {jornadas.map((jornada) => {
        const inteira = pacote.jornadas.includes(jornada.id);
        const daJornada = cursos.filter(
          (curso) => curso.rascunho.jornadaId === jornada.id,
        );
        return (
          <div key={jornada.id} className="flex flex-col gap-2">
            <div className="flex min-h-11 items-center gap-3">
              <Checkbox
                id={`${id}-${jornada.id}`}
                checked={inteira}
                onCheckedChange={(valor) =>
                  aoMudar({
                    ...pacote,
                    jornadas: alternar(
                      pacote.jornadas,
                      jornada.id,
                      valor === true,
                    ),
                  })
                }
              />
              <Label
                htmlFor={`${id}-${jornada.id}`}
                className="flex items-center gap-2 font-bold"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-3 rounded-redondo",
                    corDoPilar[jornada.pilar].preenchimento,
                  )}
                />
                Jornada {jornada.nome} inteira
              </Label>
            </div>
            <ul className="flex flex-col gap-1 pl-8">
              {daJornada.map((curso) => (
                <li key={curso.id} className="flex min-h-11 items-center gap-3">
                  <Checkbox
                    id={`${id}-${curso.id}`}
                    disabled={inteira}
                    checked={inteira || pacote.cursos.includes(curso.id)}
                    onCheckedChange={(valor) =>
                      aoMudar({
                        ...pacote,
                        cursos: alternar(
                          pacote.cursos,
                          curso.id,
                          valor === true,
                        ),
                      })
                    }
                  />
                  <Label htmlFor={`${id}-${curso.id}`}>
                    {curso.rascunho.titulo}
                  </Label>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </fieldset>
  );
}

/** Tira os cursos avulsos que já vêm pela jornada inteira. */
const pacoteLimpo = (
  pacote: PacoteContratado,
  cursos: readonly CursoEditor[],
): PacoteContratado => ({
  jornadas: pacote.jornadas,
  cursos: pacote.cursos.filter((cursoId) => {
    const curso = cursos.find((item) => item.id === cursoId);
    return (
      curso === undefined || !pacote.jornadas.includes(curso.rascunho.jornadaId)
    );
  }),
});

function NovaEmpresa({ aoFechar }: { aoFechar: () => void }) {
  const { jornadas, cursos } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const id = useId();
  const [nome, setNome] = useState("");
  const [dias, setDias] = useState("");
  const [pacote, setPacote] = useState<PacoteContratado>({
    jornadas: [],
    cursos: [],
  });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const criar = async (formulario: FormEvent<HTMLFormElement>) => {
    formulario.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    const resultado = await enviarFormulario((signal) =>
      cliente.empresas.criar(
        {
          nome: nome.trim(),
          pacote: pacoteLimpo(pacote, cursos),
          retencao: { conversasTutorDias: Number(dias) },
        },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("criar a empresa", resultado));
      return;
    }
    aoFechar();
    await router.invalidate();
  };

  return (
    <Card asChild>
      <section aria-labelledby={`${id}-titulo`}>
        <div className="flex items-center justify-between gap-4">
          <h2 id={`${id}-titulo`} className="text-titulo-3">
            Nova empresa
          </h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Fechar a nova empresa"
            aria-disabled={enviando}
            onClick={() => {
              if (!enviando) aoFechar();
            }}
          >
            <X aria-hidden />
          </Button>
        </div>
        <form
          onSubmit={(formulario) => void criar(formulario)}
          className="flex flex-col gap-5"
          noValidate
        >
          <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-nome`}>Nome</Label>
              <Input
                readOnly={enviando}
                id={`${id}-nome`}
                required
                value={nome}
                onChange={(campo) => {
                  if (enviando) return;
                  setNome(campo.target.value);
                }}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-dias`}>
                Dias que as conversas do tutor ficam guardadas
              </Label>
              <Input
                readOnly={enviando}
                id={`${id}-dias`}
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required
                value={dias}
                onChange={(campo) => {
                  if (enviando) return;
                  setDias(campo.target.value);
                }}
              />
            </div>
          </div>
          <EscolhaPacote
            jornadas={jornadas}
            cursos={cursos}
            pacote={pacote}
            aoMudar={(valor) => {
              if (enviando) return;
              setPacote(valor);
            }}
          />
          <p
            role="alert"
            className="min-h-6 text-sm font-bold text-coral-escuro"
          >
            {erro}
          </p>
          <Button type="submit" className="w-fit" aria-disabled={enviando}>
            {enviando ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : null}
            Criar empresa
          </Button>
        </form>
      </section>
    </Card>
  );
}

/** Por quantos dias as conversas do tutor ficam guardadas nesta empresa. */
function Retencao({ empresa }: { empresa: Empresa }) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const id = useId();
  const [editando, setEditando] = useState(false);
  const [dias, setDias] = useState(String(empresa.retencao.conversasTutorDias));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const botaoMudar = useRef<HTMLButtonElement>(null);
  const campoDias = useRef<HTMLInputElement>(null);
  const abriuOuFechou = useRef(false);

  // Ao abrir, o foco vai para o campo; ao fechar, volta para "Mudar".
  useEffect(() => {
    if (!abriuOuFechou.current) return;
    (editando ? campoDias.current : botaoMudar.current)?.focus();
  }, [editando]);

  const alternar = (abrir: boolean) => {
    abriuOuFechou.current = true;
    setErro(null);
    setEditando(abrir);
  };

  const salvar = async (formulario: FormEvent<HTMLFormElement>) => {
    formulario.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    const resultado = await enviarFormulario((signal) =>
      cliente.empresas.alterarRetencao(
        {
          empresaId: empresa.id,
          retencao: { conversasTutorDias: Number(dias) },
        },
        { signal },
      ),
    );
    setSalvando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("mudar a retenção", resultado));
      return;
    }
    await router.invalidate();
    alternar(false);
  };

  if (!editando) {
    return (
      <div className="flex flex-col items-start gap-2">
        <span className="font-bold">
          Guardadas por{" "}
          {plural(empresa.retencao.conversasTutorDias, "dia", "dias")}
        </span>
        <Button
          ref={botaoMudar}
          variant="outline"
          className="h-11"
          aria-label={`Mudar a retenção de ${empresa.nome}`}
          onClick={() => {
            setDias(String(empresa.retencao.conversasTutorDias));
            alternar(true);
          }}
        >
          <Pencil aria-hidden />
          Mudar
        </Button>
      </div>
    );
  }
  return (
    <form
      onSubmit={(formulario) => void salvar(formulario)}
      className="flex flex-col gap-2"
    >
      <Label htmlFor={`${id}-dias`}>Dias guardadas</Label>
      <Input
        readOnly={salvando}
        ref={campoDias}
        id={`${id}-dias`}
        required
        type="number"
        inputMode="numeric"
        min={1}
        step={1}
        value={dias}
        onChange={(campo) => {
          if (salvando) return;
          setDias(campo.target.value);
        }}
      />
      {erro === null ? null : (
        <p role="alert" className="text-sm font-bold text-destructive">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" aria-disabled={salvando}>
          {salvando ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : null}
          Salvar
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-disabled={salvando}
          onClick={() => {
            if (!salvando) alternar(false);
          }}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function CartaoEmpresa({ empresa }: { empresa: Empresa }) {
  const { jornadas, cursos } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [pacote, setPacote] = useState(empresa.pacote);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const jornadasDoPacote = jornadas.filter((jornada) =>
    empresa.pacote.jornadas.includes(jornada.id),
  );
  const nomesCursos = cursos
    .filter((curso) => empresa.pacote.cursos.includes(curso.id))
    .map((curso) => curso.rascunho.titulo);

  const salvar = async () => {
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    const resultado = await enviarFormulario((signal) =>
      cliente.empresas.alterarPacote(
        {
          empresaId: empresa.id,
          pacote: pacoteLimpo(pacote, cursos),
        },
        { signal },
      ),
    );
    setSalvando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("mudar o pacote", resultado));
      return;
    }
    setEditando(false);
    await router.invalidate();
  };

  return (
    <Card asChild>
      <li>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-titulo-3">{empresa.nome}</h2>
          {editando ? null : (
            <Button
              variant="outline"
              onClick={() => {
                setPacote(empresa.pacote);
                setEditando(true);
              }}
            >
              <Pencil aria-hidden />
              Mudar pacote
            </Button>
          )}
        </div>
        {editando ? (
          <div className="flex flex-col gap-4">
            <EscolhaPacote
              jornadas={jornadas}
              cursos={cursos}
              pacote={pacote}
              aoMudar={(valor) => {
                if (salvando) return;
                setPacote(valor);
              }}
            />
            {erro === null ? null : (
              <p role="alert" className="text-sm font-bold text-destructive">
                {erro}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button aria-disabled={salvando} onClick={() => void salvar()}>
                {salvando ? (
                  <LoaderCircle aria-hidden className="animate-spin" />
                ) : null}
                Salvar pacote
              </Button>
              <Button
                variant="outline"
                aria-disabled={salvando}
                onClick={() => {
                  if (!salvando) setEditando(false);
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <dl className="grid gap-4 md:grid-cols-3">
            <div className="flex flex-col gap-1">
              <dt className="text-sm font-bold text-muted-foreground">
                Jornadas inteiras
              </dt>
              <dd className="font-bold">
                {jornadasDoPacote.length === 0 ? (
                  "Nenhuma"
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {jornadasDoPacote.map((jornada) => (
                      <li key={jornada.id}>
                        <EtiquetaJornada
                          pilar={jornada.pilar}
                          nome={jornada.nome}
                          tema={jornada.tema}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-sm font-bold text-muted-foreground">
                Cursos avulsos
              </dt>
              <dd className="font-bold">
                {nomesCursos.length === 0 ? "Nenhum" : nomesCursos.join(", ")}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-sm font-bold text-muted-foreground">
                Conversas do tutor
              </dt>
              <dd>
                <Retencao empresa={empresa} />
              </dd>
            </div>
          </dl>
        )}
      </li>
    </Card>
  );
}

function TelaEmpresas() {
  const { empresas } = Route.useLoaderData();
  const [criando, setCriando] = useState(false);
  return (
    <div className="flex flex-col gap-8">
      <CabecalhoTela
        titulo="Empresas"
        acao={
          criando ? null : (
            <Button onClick={() => setCriando(true)}>
              <Plus aria-hidden />
              Nova empresa
            </Button>
          )
        }
      >
        As empresas clientes, o pacote de conteúdo de cada uma e por quanto
        tempo as conversas do tutor ficam guardadas.
      </CabecalhoTela>
      {criando ? <NovaEmpresa aoFechar={() => setCriando(false)} /> : null}
      {empresas.length === 0 ? (
        <EstadoVazio titulo="Nenhuma empresa cadastrada" nivel="h2">
          As empresas clientes aparecem aqui.
        </EstadoVazio>
      ) : (
        <ul className="flex flex-col gap-4">
          {empresas.map((empresa) => (
            <CartaoEmpresa key={empresa.id} empresa={empresa} />
          ))}
        </ul>
      )}
    </div>
  );
}
