import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { focarSituacao } from "@/lib/foco";
import {
  Link,
  createFileRoute,
  notFound,
  useRouter,
} from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import {
  blocoIdSchema,
  cursoIdSchema,
  tipoAulaSchema,
  type AulaEditor,
  type DadosAula,
  type EventoAoVivoResumo,
  type ModuloEditor,
  type TipoAula,
} from "@mind/contrato";

import { Confirmar } from "@/componentes/confirmar";
import {
  CabecalhoTela,
  classeSelecao,
} from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { FormCurso } from "@/componentes/form-curso";
import { SeloSituacao } from "@/componentes/situacao-conteudo";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { Textarea } from "@/componentes/ui/textarea";
import {
  enviarFormulario,
  motivoDaFalha,
  lerComPrazo,
} from "@/lib/envio-formulario";
import { formatarDiaEHora, formatarDuracao } from "@/lib/formato";
import { situacaoConteudo } from "@/lib/situacao-conteudo";

export const Route = createFileRoute("/plataforma/cursos/$cursoId/")({
  params: {
    parse: (params) => ({ cursoId: cursoIdSchema.parse(params.cursoId) }),
    stringify: (params) => ({ cursoId: params.cursoId }),
  },
  loader: async ({ context: { cliente }, params }) => {
    const [cursos, jornadas] = await Promise.all([
      lerComPrazo((signal) =>
        cliente.conteudoGestao.listarCursos(undefined, { signal }),
      ),
      lerComPrazo((signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
    ]);
    const curso = cursos.find((item) => item.id === params.cursoId);
    if (curso === undefined) throw notFound();
    const modulos = await lerComPrazo((signal) =>
      cliente.conteudoGestao.listarModulos(
        {
          cursoId: curso.id,
        },
        { signal },
      ),
    );
    const aulas = await Promise.all(
      modulos.map((modulo) =>
        lerComPrazo((signal) =>
          cliente.conteudoGestao.listarAulas(
            { moduloId: modulo.id },
            { signal },
          ),
        ),
      ),
    );
    return {
      curso,
      jornadas,
      modulos: modulos.map((modulo, indice) => ({
        modulo,
        aulas: aulas[indice] === undefined ? [] : aulas[indice],
      })),
    };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData === undefined
            ? "Curso · Plataforma · Trilhas"
            : `${loaderData.curso.rascunho.titulo} · Plataforma · Trilhas`,
      },
    ],
  }),
  component: TelaCurso,
});

const rotuloTipo: Readonly<Record<TipoAula, string>> = {
  texto: "Texto",
  video: "Vídeo",
  ao_vivo: "Ao vivo",
};

/** Troca um item de lugar com o vizinho e devolve a nova ordem dos ids. */
const trocar = <T,>(ids: readonly T[], indice: number, passo: -1 | 1) => {
  const destino = indice + passo;
  const nova = [...ids];
  const atual = nova[indice];
  const vizinho = nova[destino];
  if (atual === undefined || vizinho === undefined) return null;
  nova[indice] = vizinho;
  nova[destino] = atual;
  return nova;
};

function BotoesOrdem({
  nome,
  primeiro,
  ultimo,
  ocupado,
  aoMover,
}: {
  nome: string;
  primeiro: boolean;
  ultimo: boolean;
  ocupado: boolean;
  aoMover: (passo: -1 | 1) => void;
}) {
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Subir ${nome}`}
        disabled={primeiro || ocupado}
        onClick={() => aoMover(-1)}
      >
        <ArrowUp aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Descer ${nome}`}
        disabled={ultimo || ocupado}
        onClick={() => aoMover(1)}
      >
        <ArrowDown aria-hidden />
      </Button>
    </>
  );
}

function NovaAula({
  modulo,
  aoFechar,
}: {
  modulo: ModuloEditor;
  aoFechar: () => void;
}) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const id = useId();
  const [titulo, setTitulo] = useState("");
  const [tipo, setTipo] = useState<TipoAula>("texto");
  const [duracao, setDuracao] = useState("");
  const [eventoId, setEventoId] = useState("");
  const [abertura, setAbertura] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [agenda, setAgenda] = useState<Awaited<
    ReturnType<typeof enviarFormulario<readonly EventoAoVivoResumo[]>>
  > | null>(null);

  useEffect(() => {
    let ativa = true;
    void enviarFormulario((signal) =>
      cliente.eventosAoVivo.agenda({}, { signal }),
    ).then((resultado) => {
      if (ativa) setAgenda(resultado);
    });
    return () => {
      ativa = false;
    };
  }, [cliente]);

  const montar = (): DadosAula | string => {
    const texto = abertura.trim();
    if (texto.length === 0) return "Escreva o primeiro parágrafo da aula.";
    const base = {
      titulo: titulo.trim(),
      duracaoMinutos: Number(duracao),
      blocos: [
        {
          id: blocoIdSchema.parse(crypto.randomUUID()),
          tipo: "texto" as const,
          conteudo: [
            {
              tipo: "paragrafo" as const,
              trechos: [{ texto, negrito: false, italico: false }],
            },
          ],
        },
      ],
    };
    switch (tipo) {
      case "texto":
        return { ...base, tipo };
      case "video":
        return { ...base, tipo };
      case "ao_vivo": {
        if (agenda === null) return "Aguarde o carregamento dos encontros.";
        if (!agenda.ok) return motivoDaFalha("carregar os encontros", agenda);
        const encontro = agenda.valor.find((evento) => evento.id === eventoId);
        if (encontro === undefined) return "Escolha o encontro da aula.";
        return { ...base, tipo, encontro };
      }
    }
  };

  const criar = async (formulario: FormEvent<HTMLFormElement>) => {
    formulario.preventDefault();
    if (enviando) return;
    const dados = montar();
    if (typeof dados === "string") {
      setErro(dados);
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await enviarFormulario((signal) =>
      cliente.conteudoGestao.criarAula(
        { moduloId: modulo.id, dados },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("criar a aula", resultado));
      return;
    }
    aoFechar();
    await router.invalidate();
  };

  return (
    <form
      onSubmit={(formulario) => void criar(formulario)}
      className="grid gap-4 rounded-quadro bg-background p-4 md:grid-cols-2"
      noValidate
      aria-label={`Nova aula em ${modulo.titulo}`}
    >
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor={`${id}-titulo`}>Título da aula</Label>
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
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-tipo`}>Tipo</Label>
        <select
          id={`${id}-tipo`}
          className={classeSelecao}
          value={tipo}
          onChange={(campo) => {
            if (enviando) return;
            setTipo(tipoAulaSchema.parse(campo.target.value));
          }}
        >
          {tipoAulaSchema.options.map((opcao) => (
            <option key={opcao} value={opcao}>
              {rotuloTipo[opcao]}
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
      {tipo === "ao_vivo" ? (
        <div className="flex flex-col gap-2 md:col-span-2">
          <Label htmlFor={`${id}-evento`}>Encontro</Label>
          <select
            id={`${id}-evento`}
            required
            className={classeSelecao}
            value={eventoId}
            onChange={(campo) => {
              if (enviando) return;
              setEventoId(campo.target.value);
            }}
          >
            <option value="" disabled>
              Escolha
            </option>
            {agenda !== null && agenda.ok
              ? agenda.valor.map((evento) => (
                  <option key={evento.id} value={evento.id}>
                    {evento.titulo} · {formatarDiaEHora(evento.inicio)}
                  </option>
                ))
              : null}
          </select>
          {agenda === null ? (
            <p role="status">Carregando encontros.</p>
          ) : agenda.ok ? null : (
            <p role="alert" className="text-sm font-bold text-destructive">
              {motivoDaFalha("carregar os encontros", agenda)}
            </p>
          )}
        </div>
      ) : null}
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor={`${id}-abertura`}>Primeiro parágrafo</Label>
        <Textarea
          readOnly={enviando}
          id={`${id}-abertura`}
          required
          rows={3}
          value={abertura}
          onChange={(campo) => {
            if (enviando) return;
            setAbertura(campo.target.value);
          }}
        />
        <p className="text-sm text-muted-foreground">
          Os outros blocos entram no editor da aula.
        </p>
      </div>
      <p
        role="alert"
        className="min-h-6 text-sm font-bold text-coral-escuro md:col-span-2"
      >
        {erro}
      </p>
      <div className="flex flex-wrap gap-2 md:col-span-2">
        <Button type="submit" aria-disabled={enviando}>
          {enviando ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : null}
          Criar aula
        </Button>
        <Button type="button" variant="outline" onClick={aoFechar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function TituloModulo({
  modulo,
  aoFechar,
}: {
  modulo: ModuloEditor;
  aoFechar: () => void;
}) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const id = useId();
  const [titulo, setTitulo] = useState(modulo.titulo);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async (formulario: FormEvent<HTMLFormElement>) => {
    formulario.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    const resultado = await enviarFormulario((signal) =>
      cliente.conteudoGestao.editarModulo(
        {
          moduloId: modulo.id,
          dados: { titulo: titulo.trim() },
        },
        { signal },
      ),
    );
    setSalvando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("renomear", resultado));
      return;
    }
    aoFechar();
    await router.invalidate();
  };

  return (
    <form
      onSubmit={(formulario) => void salvar(formulario)}
      className="flex flex-1 flex-col gap-2"
      noValidate
    >
      <Label htmlFor={`${id}-titulo`}>Título do módulo</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          readOnly={salvando}
          id={`${id}-titulo`}
          className="min-w-48 flex-1"
          value={titulo}
          onChange={(campo) => {
            if (salvando) return;
            setTitulo(campo.target.value);
          }}
        />
        <Button type="submit" aria-disabled={salvando}>
          {salvando ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : null}
          Salvar
        </Button>
        <Button type="button" variant="outline" onClick={aoFechar}>
          Cancelar
        </Button>
      </div>
      {erro === null ? null : (
        <p role="alert" className="text-sm font-bold text-destructive">
          {erro}
        </p>
      )}
    </form>
  );
}

function CartaoModulo({
  modulo,
  aulas,
  indice,
  total,
  ordenandoModulos,
  aoMover,
}: {
  modulo: ModuloEditor;
  aulas: readonly AulaEditor[];
  indice: number;
  total: number;
  ordenandoModulos: boolean;
  aoMover: (passo: -1 | 1) => void;
}) {
  const { cliente } = Route.useRouteContext();
  const { cursoId } = Route.useParams();
  const router = useRouter();
  const [renomeando, setRenomeando] = useState(false);
  const [criandoAula, setCriandoAula] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ordenandoAulas, setOrdenandoAulas] = useState(false);
  const travaOrdem = useRef(false);

  const moverAula = async (posicao: number, passo: -1 | 1) => {
    if (travaOrdem.current) return;
    const ids = trocar(
      aulas.map((aula) => aula.id),
      posicao,
      passo,
    );
    if (ids === null) return;
    travaOrdem.current = true;
    setOrdenandoAulas(true);
    const resultado = await enviarFormulario((signal) =>
      cliente.conteudoGestao.reordenarAulas(
        { moduloId: modulo.id, ids },
        { signal },
      ),
    );
    if (!resultado.ok) {
      setErro(motivoDaFalha("mudar a ordem", resultado));
      travaOrdem.current = false;
      setOrdenandoAulas(false);
      return;
    }
    setErro(null);
    await router.invalidate();
    travaOrdem.current = false;
    setOrdenandoAulas(false);
  };

  return (
    <Card asChild>
      <li>
        <div className="flex flex-wrap items-center gap-2">
          {renomeando ? (
            <TituloModulo
              modulo={modulo}
              aoFechar={() => setRenomeando(false)}
            />
          ) : (
            <>
              <h3 className="min-w-0 basis-full text-lg font-black sm:basis-0 sm:flex-1">
                <span className="text-muted-foreground">
                  Módulo {indice + 1} ·{" "}
                </span>
                {modulo.titulo}
              </h3>
              <BotoesOrdem
                nome={`o módulo ${modulo.titulo}`}
                primeiro={indice === 0}
                ultimo={indice === total - 1}
                ocupado={ordenandoModulos}
                aoMover={aoMover}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Renomear o módulo ${modulo.titulo}`}
                onClick={() => setRenomeando(true)}
              >
                <Pencil aria-hidden />
              </Button>
              <Confirmar
                gatilho={
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Excluir o módulo ${modulo.titulo}`}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                }
                titulo={`Excluir o módulo ${modulo.titulo}?`}
                rotuloAcao="Excluir módulo"
                aoConfirmar={async () => {
                  const resultado = await enviarFormulario((signal) =>
                    cliente.conteudoGestao.excluirModulo(
                      {
                        moduloId: modulo.id,
                      },
                      { signal },
                    ),
                  );
                  if (!resultado.ok) return motivoDaFalha("excluir", resultado);
                  await router.invalidate();
                  return null;
                }}
              >
                As aulas deste módulo também são excluídas e não voltam.
              </Confirmar>
            </>
          )}
        </div>

        {aulas.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma aula neste módulo.
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {aulas.map((aula, posicao) => (
              <li
                key={aula.id}
                className="flex flex-wrap items-center gap-2 rounded-quadro bg-background px-4 py-2"
              >
                <Link
                  to="/plataforma/cursos/$cursoId/modulos/$moduloId/aulas/$aulaId"
                  params={{ cursoId, moduloId: modulo.id, aulaId: aula.id }}
                  className="flex min-h-11 min-w-0 basis-full flex-col justify-center font-bold underline-offset-4 hover:underline sm:basis-0 sm:flex-1"
                >
                  {aula.rascunho.titulo}
                  <span className="text-sm font-normal text-muted-foreground">
                    {rotuloTipo[aula.rascunho.tipo]} ·{" "}
                    {formatarDuracao(aula.rascunho.duracaoMinutos)}
                  </span>
                </Link>
                <SeloSituacao
                  situacao={situacaoConteudo(aula.rascunho, aula.publicada)}
                />
                <BotoesOrdem
                  nome={`a aula ${aula.rascunho.titulo}`}
                  primeiro={posicao === 0}
                  ultimo={posicao === aulas.length - 1}
                  ocupado={ordenandoAulas}
                  aoMover={(passo) => void moverAula(posicao, passo)}
                />
                <Confirmar
                  gatilho={
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Excluir a aula ${aula.rascunho.titulo}`}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  }
                  titulo={`Excluir a aula ${aula.rascunho.titulo}?`}
                  rotuloAcao="Excluir aula"
                  aoConfirmar={async () => {
                    const resultado = await enviarFormulario((signal) =>
                      cliente.conteudoGestao.excluirAula(
                        { aulaId: aula.id },
                        { signal },
                      ),
                    );
                    if (!resultado.ok)
                      return motivoDaFalha("excluir", resultado);
                    await router.invalidate();
                    return null;
                  }}
                >
                  O rascunho e a versão publicada desta aula saem do curso.
                </Confirmar>
              </li>
            ))}
          </ol>
        )}
        {erro === null ? null : (
          <p role="alert" className="text-sm font-bold text-destructive">
            {erro}
          </p>
        )}
        {criandoAula ? (
          <NovaAula modulo={modulo} aoFechar={() => setCriandoAula(false)} />
        ) : (
          <Button
            variant="outline"
            className="w-fit"
            onClick={() => setCriandoAula(true)}
          >
            <Plus aria-hidden />
            Nova aula
          </Button>
        )}
      </li>
    </Card>
  );
}

function NovoModulo({ aoFechar }: { aoFechar: () => void }) {
  const { cliente } = Route.useRouteContext();
  const { cursoId } = Route.useParams();
  const router = useRouter();
  const id = useId();
  const [titulo, setTitulo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const criar = async (formulario: FormEvent<HTMLFormElement>) => {
    formulario.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    const resultado = await enviarFormulario((signal) =>
      cliente.conteudoGestao.criarModulo(
        {
          cursoId,
          dados: { titulo: titulo.trim() },
        },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("criar o módulo", resultado));
      return;
    }
    aoFechar();
    await router.invalidate();
  };

  return (
    <Card asChild>
      <form
        onSubmit={(formulario) => void criar(formulario)}
        noValidate
        aria-label="Novo módulo"
      >
        <Label htmlFor={`${id}-titulo`}>Título do novo módulo</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            readOnly={enviando}
            id={`${id}-titulo`}
            className="min-w-48 flex-1"
            value={titulo}
            onChange={(campo) => {
              if (enviando) return;
              setTitulo(campo.target.value);
            }}
          />
          <Button type="submit" aria-disabled={enviando}>
            {enviando ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : null}
            Criar módulo
          </Button>
          <Button type="button" variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
        </div>
        {erro === null ? null : (
          <p role="alert" className="text-sm font-bold text-destructive">
            {erro}
          </p>
        )}
      </form>
    </Card>
  );
}

function TelaCurso() {
  const { curso, jornadas, modulos } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [criandoModulo, setCriandoModulo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [publicando, setPublicando] = useState(false);
  const [alterado, setAlterado] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [ordenandoModulos, setOrdenandoModulos] = useState(false);
  const travaOrdem = useRef(false);
  const regiaoSituacao = useRef<HTMLDivElement>(null);
  const situacao = situacaoConteudo(curso.rascunho, curso.publicado);

  const publicar = async (botao: HTMLElement) => {
    if (publicando || alterado || salvando) return;
    setPublicando(true);
    const resultado = await enviarFormulario((signal) =>
      cliente.conteudoGestao.publicarCurso({ cursoId: curso.id }, { signal }),
    );
    if (!resultado.ok) {
      setPublicando(false);
      setAviso(motivoDaFalha("publicar", resultado));
      return;
    }
    focarSituacao(botao, regiaoSituacao.current, () =>
      setAviso(
        "Curso publicado. As aulas que ainda estão em rascunho continuam fora do catálogo até serem publicadas.",
      ),
    );
    await router.invalidate();
    setPublicando(false);
  };

  const moverModulo = async (indice: number, passo: -1 | 1) => {
    if (travaOrdem.current) return;
    const ids = trocar(
      modulos.map(({ modulo }) => modulo.id),
      indice,
      passo,
    );
    if (ids === null) return;
    travaOrdem.current = true;
    setOrdenandoModulos(true);
    const resultado = await enviarFormulario((signal) =>
      cliente.conteudoGestao.reordenarModulos(
        { cursoId: curso.id, ids },
        { signal },
      ),
    );
    if (!resultado.ok) {
      setAviso(motivoDaFalha("mudar a ordem", resultado));
      travaOrdem.current = false;
      setOrdenandoModulos(false);
      return;
    }
    await router.invalidate();
    travaOrdem.current = false;
    setOrdenandoModulos(false);
  };

  return (
    <div className="flex flex-col gap-8">
      <Link
        to="/plataforma/cursos"
        className="inline-flex min-h-11 w-fit items-center gap-2 pt-4 text-sm font-bold underline underline-offset-4"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Cursos e jornadas
      </Link>
      <CabecalhoTela
        titulo={curso.rascunho.titulo}
        acao={
          <div className="flex flex-wrap items-center gap-3">
            <SeloSituacao situacao={situacao} />
            <Button
              disabled={
                !publicando &&
                (situacao === "publicado" || alterado || salvando)
              }
              aria-disabled={publicando}
              onClick={(evento) => void publicar(evento.currentTarget)}
            >
              {publicando ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : null}
              Publicar curso
            </Button>
          </div>
        }
      >
        {curso.rascunho.subtitulo}
      </CabecalhoTela>
      <div ref={regiaoSituacao} role="status" tabIndex={-1}>
        {alterado || salvando ? (
          <p>Salve as alterações do curso antes de publicar.</p>
        ) : null}
        {aviso === null ? null : (
          <p className="rounded-quadro bg-amarelo px-4 py-3 font-bold">
            {aviso}
          </p>
        )}
      </div>

      <section className="flex flex-col gap-4" aria-labelledby="modulos">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="modulos" className="text-titulo-3">
            Módulos e aulas
          </h2>
          {criandoModulo ? null : (
            <Button variant="outline" onClick={() => setCriandoModulo(true)}>
              <Plus aria-hidden />
              Novo módulo
            </Button>
          )}
        </div>
        {criandoModulo ? (
          <NovoModulo aoFechar={() => setCriandoModulo(false)} />
        ) : null}
        {modulos.length === 0 ? (
          <EstadoVazio titulo="Nenhum módulo ainda">
            Um curso tem módulos, e cada módulo, as suas aulas.
          </EstadoVazio>
        ) : (
          <ol className="flex flex-col gap-4">
            {modulos.map(({ modulo, aulas }, indice) => (
              <CartaoModulo
                key={modulo.id}
                modulo={modulo}
                aulas={aulas}
                indice={indice}
                total={modulos.length}
                ordenandoModulos={ordenandoModulos}
                aoMover={(passo) => void moverModulo(indice, passo)}
              />
            ))}
          </ol>
        )}
      </section>

      <Card asChild>
        <section aria-labelledby="dados-curso">
          <h2 id="dados-curso" className="text-titulo-3">
            Dados do curso
          </h2>
          <fieldset disabled={publicando} onChange={() => setAlterado(true)}>
            <FormCurso
              key={JSON.stringify(curso.rascunho)}
              jornadas={jornadas}
              inicial={curso.rascunho}
              rotuloEnviar="Salvar rascunho"
              aoEnviar={async (dados) => {
                setSalvando(true);
                const resultado = await enviarFormulario((signal) =>
                  cliente.conteudoGestao.editarCurso(
                    {
                      cursoId: curso.id,
                      dados,
                    },
                    { signal },
                  ),
                );
                if (!resultado.ok) {
                  setSalvando(false);
                  return motivoDaFalha("salvar", resultado);
                }
                setAviso("Rascunho do curso salvo.");
                await router.invalidate();
                setAlterado(false);
                setSalvando(false);
                return null;
              }}
            />
          </fieldset>
        </section>
      </Card>

      <section className="flex flex-col gap-3" aria-labelledby="excluir-curso">
        <h2 id="excluir-curso" className="text-titulo-3">
          Excluir o curso
        </h2>
        <p className="leitura text-muted-foreground">
          O curso sai do catálogo com os módulos e as aulas.
        </p>
        <Confirmar
          gatilho={
            <Button variant="outline" className="w-fit">
              <Trash2 aria-hidden />
              Excluir curso
            </Button>
          }
          titulo={`Excluir ${curso.rascunho.titulo}?`}
          rotuloAcao="Excluir curso"
          aoConfirmar={async () => {
            const resultado = await enviarFormulario((signal) =>
              cliente.conteudoGestao.excluirCurso(
                { cursoId: curso.id },
                { signal },
              ),
            );
            if (!resultado.ok) return motivoDaFalha("excluir", resultado);
            await router.navigate({ to: "/plataforma/cursos" });
            return null;
          }}
        >
          O curso, os módulos e as aulas são excluídos e não voltam.
        </Confirmar>
      </section>
    </div>
  );
}
