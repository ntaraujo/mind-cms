import { useId, useState, type FormEvent } from "react";
import {
  Link,
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { ChevronRight, LoaderCircle, Plus, X } from "lucide-react";

import {
  modalidadeEventoSchema,
  type EmpresaId,
  type EventoAoVivoResumo,
  type Jornada,
  type ModalidadeEvento,
} from "@mind/contrato";

import {
  CabecalhoTela,
  classeSelecao,
} from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { SeletorEmpresa } from "@/componentes/seletor-empresa";
import { Badge } from "@/componentes/ui/badge";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import {
  enviarFormulario,
  motivoDaFalha,
  lerComPrazo,
} from "@/lib/envio-formulario";
import { empresaEscolhida, lerEmpresaAlvo } from "@/lib/empresa-alvo";
import { rotuloModalidade, situacaoDoEvento } from "@/lib/eventos";
import { formatarDiaEHora, formatarDuracao } from "@/lib/formato";

export const Route = createFileRoute("/plataforma/eventos/")({
  validateSearch: lerEmpresaAlvo,
  loaderDeps: ({ search }) => ({ empresa: empresaEscolhida(search) }),
  loader: async ({ context: { cliente }, deps: { empresa } }) => {
    const [empresas, jornadas, agenda] = await Promise.all([
      lerComPrazo((signal) => cliente.empresas.listar(undefined, { signal })),
      lerComPrazo((signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
      empresa === null
        ? Promise.resolve([])
        : lerComPrazo((signal) =>
            cliente.eventosAoVivo.agenda({ empresaId: empresa }, { signal }),
          ),
    ]);
    return { empresas, jornadas, agenda };
  },
  head: () => ({ meta: [{ title: "Eventos · Plataforma · Trilhas" }] }),
  component: TelaEventos,
});

const rotuloSituacao = {
  futuro: "Agendado",
  agora: "Acontecendo",
  encerrado: "Encerrado",
} as const;

function LinhaEvento({
  evento,
  empresa,
  agora,
}: {
  evento: EventoAoVivoResumo;
  empresa: EmpresaId;
  agora: Date;
}) {
  const situacao = situacaoDoEvento(evento, agora);
  const conteudo = (
    <>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-sm font-bold text-muted-foreground">
          {formatarDiaEHora(evento.inicio)} ·{" "}
          {formatarDuracao(evento.duracaoMinutos)}
        </p>
        <h3 className="text-lg font-black">{evento.titulo}</h3>
        <p className="text-sm text-muted-foreground">
          {rotuloModalidade[evento.modalidade]} · {evento.local}
        </p>
        {/* No celular o selo desce para baixo do título. */}
        <Badge
          className="mt-1 sm:hidden"
          variant={situacao === "agora" ? "sucesso" : "outline"}
        >
          {rotuloSituacao[situacao]}
        </Badge>
      </div>
      <Badge
        className="max-sm:hidden"
        variant={situacao === "agora" ? "sucesso" : "outline"}
      >
        {rotuloSituacao[situacao]}
      </Badge>
    </>
  );
  return (
    <li>
      <Link
        to="/plataforma/eventos/$eventoId"
        params={{ eventoId: evento.id }}
        search={{ empresa }}
        className="flex items-center gap-4 rounded-cartao bg-card p-5 transition-colors hover:bg-muted"
      >
        {conteudo}
        <ChevronRight aria-hidden className="size-5 shrink-0" />
      </Link>
    </li>
  );
}

/** "2026-12-21T19:30" do campo de data e hora local vira instante ISO. */
const instanteDoCampo = (valor: string) => new Date(valor).toISOString();

function NovoEvento({
  empresaId,
  jornadas,
  aoFechar,
  enviando,
  setEnviando,
}: {
  empresaId: EmpresaId;
  jornadas: readonly Jornada[];
  aoFechar: () => void;
  enviando: boolean;
  setEnviando: (enviando: boolean) => void;
}) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const id = useId();
  const [titulo, setTitulo] = useState("");
  const [jornadaId, setJornadaId] = useState("");
  const [inicio, setInicio] = useState("");
  const [duracao, setDuracao] = useState("60");
  const [modalidade, setModalidade] = useState<ModalidadeEvento>("online");
  const [local, setLocal] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const jornada = jornadas.find((item) => item.id === jornadaId);

  const criar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (enviando) return;
    if (jornada === undefined) {
      setErro("Escolha a jornada do evento.");
      return;
    }
    if (inicio === "") {
      setErro("Informe o dia e a hora de início.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await enviarFormulario((signal) =>
      cliente.eventosAoVivo.criarEvento(
        {
          empresaId,
          titulo: titulo.trim(),
          jornadaId: jornada.id,
          inicio: instanteDoCampo(inicio),
          duracaoMinutos: Number(duracao),
          modalidade,
          local: local.trim(),
        },
        { signal },
      ),
    );
    if (!resultado.ok) {
      setEnviando(false);
      setErro(motivoDaFalha("criar o evento", resultado));
      return;
    }
    await router.navigate({
      to: "/plataforma/eventos/$eventoId",
      params: { eventoId: resultado.valor.id },
      search: { empresa: empresaId },
    });
    setEnviando(false);
  };

  return (
    <Card asChild>
      <section aria-labelledby={`${id}-titulo`}>
        <div className="flex items-center justify-between gap-4">
          <h2 id={`${id}-titulo`} className="text-titulo-3">
            Novo evento
          </h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Fechar o novo evento"
            aria-disabled={enviando}
            onClick={() => {
              if (!enviando) aoFechar();
            }}
          >
            <X aria-hidden />
          </Button>
        </div>
        <form
          onSubmit={(evento) => void criar(evento)}
          className="grid gap-5 md:grid-cols-2"
          noValidate
        >
          <div className="flex flex-col gap-2 md:col-span-2">
            <Label htmlFor={`${id}-nome`}>Título</Label>
            <Input
              readOnly={enviando}
              id={`${id}-nome`}
              required
              value={titulo}
              onChange={(evento) => {
                if (enviando) return;
                setTitulo(evento.target.value);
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
              onChange={(evento) => {
                if (enviando) return;
                setJornadaId(evento.target.value);
              }}
            >
              <option value="" disabled>
                Escolha
              </option>
              {jornadas.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-modalidade`}>Modalidade</Label>
            <select
              id={`${id}-modalidade`}
              className={classeSelecao}
              value={modalidade}
              onChange={(evento) => {
                if (enviando) return;
                setModalidade(
                  modalidadeEventoSchema.parse(evento.target.value),
                );
              }}
            >
              {modalidadeEventoSchema.options.map((opcao) => (
                <option key={opcao} value={opcao}>
                  {rotuloModalidade[opcao]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-inicio`}>Início</Label>
            <Input
              readOnly={enviando}
              id={`${id}-inicio`}
              type="datetime-local"
              required
              value={inicio}
              onChange={(evento) => {
                if (enviando) return;
                setInicio(evento.target.value);
              }}
            />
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
              onChange={(evento) => {
                if (enviando) return;
                setDuracao(evento.target.value);
              }}
            />
          </div>
          <div className="flex flex-col gap-2 md:col-span-2">
            <Label htmlFor={`${id}-local`}>Local</Label>
            <Input
              readOnly={enviando}
              id={`${id}-local`}
              required
              placeholder="Auditório, endereço ou sala online"
              value={local}
              onChange={(evento) => {
                if (enviando) return;
                setLocal(evento.target.value);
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
              {enviando ? "Criando" : "Criar evento"}
            </Button>
          </div>
        </form>
      </section>
    </Card>
  );
}

function TelaEventos() {
  const { empresas, agenda, jornadas } = Route.useLoaderData();
  const empresa = empresaEscolhida(Route.useSearch());
  const navegar = useNavigate({ from: Route.fullPath });
  const [criando, setCriando] = useState<EmpresaId | null>(null);
  const [enviando, setEnviando] = useState(false);
  const agora = new Date();
  const abertos = agenda.filter(
    (evento) => situacaoDoEvento(evento, agora) !== "encerrado",
  );
  const encerrados = agenda
    .filter((evento) => situacaoDoEvento(evento, agora) === "encerrado")
    .reverse();

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoTela
        titulo="Eventos"
        acao={
          criando !== null || empresa === null ? null : (
            <Button onClick={() => setCriando(empresa)}>
              <Plus aria-hidden />
              Novo evento
            </Button>
          )
        }
      >
        Lives e encontros presenciais, com as sessões de cada um e a gravação.
      </CabecalhoTela>

      <fieldset disabled={enviando}>
        <SeletorEmpresa
          empresas={empresas}
          atual={empresa}
          aoEscolher={(escolhida) => {
            setCriando(null);
            void navegar({ search: { empresa: escolhida } });
          }}
        />
      </fieldset>

      {criando === null ? null : (
        <NovoEvento
          empresaId={criando}
          jornadas={jornadas}
          aoFechar={() => setCriando(null)}
          enviando={enviando}
          setEnviando={setEnviando}
        />
      )}

      {empresa === null ? (
        <EstadoVazio titulo="Escolha a empresa" nivel="h2">
          Os eventos são de cada empresa cliente. Escolha uma para ver a agenda
          dela e criar eventos.
        </EstadoVazio>
      ) : (
        <>
          <section
            className="flex flex-col gap-4"
            aria-labelledby="eventos-abertos"
          >
            <h2 id="eventos-abertos" className="text-titulo-3">
              Agendados e acontecendo
            </h2>
            {abertos.length === 0 ? (
              <EstadoVazio titulo="Nenhum evento agendado">
                Os eventos criados aqui aparecem nesta lista até terminarem.
              </EstadoVazio>
            ) : (
              <ul className="flex flex-col gap-3">
                {abertos.map((evento) => (
                  <LinhaEvento
                    key={evento.id}
                    evento={evento}
                    empresa={empresa}
                    agora={agora}
                  />
                ))}
              </ul>
            )}
          </section>

          {encerrados.length === 0 ? null : (
            <section
              className="flex flex-col gap-4"
              aria-labelledby="eventos-encerrados"
            >
              <h2 id="eventos-encerrados" className="text-titulo-3">
                Encerrados
              </h2>
              <ul className="flex flex-col gap-3">
                {encerrados.map((evento) => (
                  <LinhaEvento
                    key={evento.id}
                    evento={evento}
                    empresa={empresa}
                    agora={agora}
                  />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
