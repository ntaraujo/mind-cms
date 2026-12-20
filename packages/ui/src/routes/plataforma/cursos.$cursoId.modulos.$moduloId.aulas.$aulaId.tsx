import { useEffect, useId, useState } from "react";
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
  Plus,
  Trash2,
} from "lucide-react";

import {
  aulaIdSchema,
  blocoIdSchema,
  cursoIdSchema,
  moduloIdSchema,
  type AulaPublicada,
  type BlocoAula,
  type BlocoId,
  type DadosAula,
  type SituacaoIndexacaoAula,
  type TextoRico,
  type VersaoConteudoId,
} from "@mind/contrato";

import { EditorTextoRico } from "@/componentes/editor-texto";
import {
  CabecalhoTela,
  classeSelecao,
} from "@/componentes/estrutura-plataforma";
import { SeloSituacao } from "@/componentes/situacao-conteudo";
import { Badge } from "@/componentes/ui/badge";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { Textarea } from "@/componentes/ui/textarea";
import { enviarFormulario } from "@/lib/envio-formulario";
import { formatarDiaEHora } from "@/lib/formato";
import { situacaoConteudo } from "@/lib/situacao-conteudo";

export const Route = createFileRoute(
  "/plataforma/cursos/$cursoId/modulos/$moduloId/aulas/$aulaId",
)({
  params: {
    parse: (params) => ({
      cursoId: cursoIdSchema.parse(params.cursoId),
      moduloId: moduloIdSchema.parse(params.moduloId),
      aulaId: aulaIdSchema.parse(params.aulaId),
    }),
    stringify: (params) => ({
      cursoId: params.cursoId,
      moduloId: params.moduloId,
      aulaId: params.aulaId,
    }),
  },
  loader: async ({ context: { cliente }, params }) => {
    const aulas = await enviarFormulario(
      cliente.conteudoGestao.listarAulas({ moduloId: params.moduloId }),
    );
    if (!aulas.ok && aulas.codigo === "NAO_ENCONTRADO") throw notFound();
    if (!aulas.ok) throw new Error(aulas.mensagem);
    const aula = aulas.valor.find((item) => item.id === params.aulaId);
    if (aula === undefined) throw notFound();
    return aula;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData === undefined
            ? "Aula · Plataforma · Trilhas"
            : `${loaderData.rascunho.titulo} · Plataforma · Trilhas`,
      },
    ],
  }),
  component: TelaAula,
});

/**
 * O bloco enquanto é editado: o texto rico pode ficar vazio e os números são
 * texto do campo. Ao salvar, cada bloco vira o `BlocoAula` do contrato, ou a
 * tela diz qual bloco falta completar.
 */
type BlocoEmEdicao =
  | { id: BlocoId; tipo: "texto"; conteudo: TextoRico | null }
  | { id: BlocoId; tipo: "aplique"; conteudo: TextoRico | null }
  | {
      id: BlocoId;
      tipo: "video";
      url: string;
      legendasUrl: string;
      duracaoSegundos: string;
    }
  | {
      id: BlocoId;
      tipo: "imagem";
      url: string;
      descricao: string;
      legenda: string;
    }
  | { id: BlocoId; tipo: "citacao"; texto: string; autoria: string }
  | { id: BlocoId; tipo: "reflita"; pergunta: string }
  | { id: BlocoId; tipo: "material"; titulo: string; url: string };

type TipoBloco = BlocoEmEdicao["tipo"];

const rotuloBloco: Readonly<Record<TipoBloco, string>> = {
  texto: "Texto",
  aplique: "Aplique isso",
  video: "Vídeo",
  imagem: "Imagem",
  citacao: "Citação",
  reflita: "Reflita",
  material: "Material",
};

const tiposBloco: readonly TipoBloco[] = [
  "texto",
  "aplique",
  "reflita",
  "video",
  "imagem",
  "citacao",
  "material",
];

const emEdicao = (bloco: BlocoAula): BlocoEmEdicao => {
  switch (bloco.tipo) {
    case "texto":
    case "aplique":
      return { id: bloco.id, tipo: bloco.tipo, conteudo: bloco.conteudo };
    case "video":
      return {
        id: bloco.id,
        tipo: "video",
        url: bloco.url,
        legendasUrl: bloco.legendasUrl,
        duracaoSegundos: String(bloco.duracaoSegundos),
      };
    case "imagem":
      return {
        id: bloco.id,
        tipo: "imagem",
        url: bloco.url,
        descricao: bloco.descricao,
        legenda: bloco.legenda === null ? "" : bloco.legenda,
      };
    case "citacao":
      return { ...bloco };
    case "reflita":
      return { ...bloco };
    case "material":
      return { ...bloco };
  }
};

const novoBloco = (tipo: TipoBloco): BlocoEmEdicao => {
  const id = blocoIdSchema.parse(crypto.randomUUID());
  switch (tipo) {
    case "texto":
    case "aplique":
      return { id, tipo, conteudo: null };
    case "video":
      return { id, tipo, url: "", legendasUrl: "", duracaoSegundos: "" };
    case "imagem":
      return { id, tipo, url: "", descricao: "", legenda: "" };
    case "citacao":
      return { id, tipo, texto: "", autoria: "" };
    case "reflita":
      return { id, tipo, pergunta: "" };
    case "material":
      return { id, tipo, titulo: "", url: "" };
  }
};

/** O bloco do contrato, ou o que falta preencher nele. */
const doContrato = (bloco: BlocoEmEdicao): BlocoAula | string => {
  switch (bloco.tipo) {
    case "texto":
    case "aplique":
      return bloco.conteudo === null
        ? "o texto está vazio"
        : { id: bloco.id, tipo: bloco.tipo, conteudo: bloco.conteudo };
    case "video": {
      const duracao = Number(bloco.duracaoSegundos);
      if (!Number.isInteger(duracao) || duracao <= 0)
        return "a duração em segundos precisa ser um número inteiro";
      return {
        id: bloco.id,
        tipo: "video",
        url: bloco.url.trim(),
        legendasUrl: bloco.legendasUrl.trim(),
        duracaoSegundos: duracao,
      };
    }
    case "imagem": {
      const legenda = bloco.legenda.trim();
      return {
        id: bloco.id,
        tipo: "imagem",
        url: bloco.url.trim(),
        descricao: bloco.descricao.trim(),
        legenda: legenda.length === 0 ? null : legenda,
      };
    }
    case "citacao":
      return {
        id: bloco.id,
        tipo: "citacao",
        texto: bloco.texto.trim(),
        autoria: bloco.autoria.trim(),
      };
    case "reflita":
      return { id: bloco.id, tipo: "reflita", pergunta: bloco.pergunta.trim() };
    case "material":
      return {
        id: bloco.id,
        tipo: "material",
        titulo: bloco.titulo.trim(),
        url: bloco.url.trim(),
      };
  }
};

function CampoTexto({
  id,
  rotulo,
  valor,
  aoMudar,
  tipo = "text",
}: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  tipo?: "text" | "url" | "number";
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input
        id={id}
        type={tipo}
        inputMode={
          tipo === "number" ? "numeric" : tipo === "url" ? "url" : undefined
        }
        value={valor}
        onChange={(campo) => aoMudar(campo.target.value)}
      />
    </div>
  );
}

function CamposDoBloco({
  bloco,
  aoMudar,
}: {
  bloco: BlocoEmEdicao;
  aoMudar: (bloco: BlocoEmEdicao) => void;
}) {
  const id = useId();
  switch (bloco.tipo) {
    case "texto":
    case "aplique":
      return (
        <EditorTextoRico
          id={`${id}-texto`}
          rotulo={rotuloBloco[bloco.tipo]}
          valor={bloco.conteudo}
          aoMudar={(conteudo) => aoMudar({ ...bloco, conteudo })}
        />
      );
    case "video":
      return (
        <div className="grid gap-4 md:grid-cols-2">
          <CampoTexto
            id={`${id}-url`}
            rotulo="Endereço do vídeo (MP4)"
            tipo="url"
            valor={bloco.url}
            aoMudar={(url) => aoMudar({ ...bloco, url })}
          />
          <CampoTexto
            id={`${id}-legendas`}
            rotulo="Endereço das legendas (VTT)"
            tipo="url"
            valor={bloco.legendasUrl}
            aoMudar={(legendasUrl) => aoMudar({ ...bloco, legendasUrl })}
          />
          <CampoTexto
            id={`${id}-duracao`}
            rotulo="Duração em segundos"
            tipo="number"
            valor={bloco.duracaoSegundos}
            aoMudar={(duracaoSegundos) =>
              aoMudar({ ...bloco, duracaoSegundos })
            }
          />
        </div>
      );
    case "imagem":
      return (
        <div className="grid gap-4 md:grid-cols-2">
          <CampoTexto
            id={`${id}-url`}
            rotulo="Endereço da imagem"
            tipo="url"
            valor={bloco.url}
            aoMudar={(url) => aoMudar({ ...bloco, url })}
          />
          <CampoTexto
            id={`${id}-descricao`}
            rotulo="Descrição para quem não vê a imagem"
            valor={bloco.descricao}
            aoMudar={(descricao) => aoMudar({ ...bloco, descricao })}
          />
          <CampoTexto
            id={`${id}-legenda`}
            rotulo="Legenda (se houver)"
            valor={bloco.legenda}
            aoMudar={(legenda) => aoMudar({ ...bloco, legenda })}
          />
        </div>
      );
    case "citacao":
      return (
        <div className="grid gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-texto`}>Citação</Label>
            <Textarea
              id={`${id}-texto`}
              rows={3}
              value={bloco.texto}
              onChange={(campo) =>
                aoMudar({ ...bloco, texto: campo.target.value })
              }
            />
          </div>
          <CampoTexto
            id={`${id}-autoria`}
            rotulo="Autoria"
            valor={bloco.autoria}
            aoMudar={(autoria) => aoMudar({ ...bloco, autoria })}
          />
        </div>
      );
    case "reflita":
      return (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-pergunta`}>Pergunta de reflexão</Label>
          <Textarea
            id={`${id}-pergunta`}
            rows={2}
            value={bloco.pergunta}
            onChange={(campo) =>
              aoMudar({ ...bloco, pergunta: campo.target.value })
            }
          />
        </div>
      );
    case "material":
      return (
        <div className="grid gap-4 md:grid-cols-2">
          <CampoTexto
            id={`${id}-titulo`}
            rotulo="Nome do material"
            valor={bloco.titulo}
            aoMudar={(titulo) => aoMudar({ ...bloco, titulo })}
          />
          <CampoTexto
            id={`${id}-url`}
            rotulo="Endereço do material"
            tipo="url"
            valor={bloco.url}
            aoMudar={(url) => aoMudar({ ...bloco, url })}
          />
        </div>
      );
  }
}

const dadosDaAula = (
  aula: AulaPublicada,
  titulo: string,
  duracaoMinutos: number,
  blocos: BlocoAula[],
): DadosAula => {
  const base = { titulo, duracaoMinutos, blocos };
  switch (aula.tipo) {
    case "texto":
      return { ...base, tipo: "texto" };
    case "video":
      return { ...base, tipo: "video" };
    case "ao_vivo":
      return { ...base, tipo: "ao_vivo", encontro: aula.encontro };
  }
};

type Indexacao =
  | { readonly fase: "lendo" }
  | {
      readonly fase: "lida";
      readonly situacao: SituacaoIndexacaoAula["situacao"];
    }
  | { readonly fase: "falhou"; readonly motivo: string };

const textoIndexacao = {
  indexada: "O tutor confirmou que esta versão publicada está no índice dele.",
  nao_confirmada:
    "O tutor ainda não confirmou esta versão publicada. Até confirmar, ele pode responder sem esta aula.",
} as const;

/**
 * A situação no tutor é da versão publicada exata. O rascunho nunca é
 * indexado, então aula sem publicação não pergunta nada ao tutor.
 */
function IndexacaoNoTutor({
  aulaId,
  versaoId,
}: {
  aulaId: AulaPublicada["id"];
  versaoId: VersaoConteudoId | null;
}) {
  const { cliente } = Route.useRouteContext();
  const [indexacao, setIndexacao] = useState<Indexacao>({ fase: "lendo" });

  useEffect(() => {
    if (versaoId === null) return;
    let ativo = true;
    setIndexacao({ fase: "lendo" });
    void enviarFormulario(
      cliente.tutor.situacaoIndexacaoAula({ aulaId, versaoId }),
    ).then((resultado) => {
      if (!ativo) return;
      setIndexacao(
        resultado.ok
          ? { fase: "lida", situacao: resultado.valor.situacao }
          : { fase: "falhou", motivo: resultado.mensagem },
      );
    });
    return () => {
      ativo = false;
    };
  }, [cliente, aulaId, versaoId]);

  return (
    <section
      aria-labelledby="indexacao-tutor"
      className="flex flex-col gap-2 rounded-quadro bg-card p-5"
    >
      <h2 id="indexacao-tutor" className="text-sm font-bold">
        No tutor
      </h2>
      <div role="status" className="flex flex-wrap items-center gap-3 text-sm">
        {versaoId === null ? (
          <>
            <Badge variant="outline">Sem versão publicada</Badge>
            <span className="text-muted-foreground">
              O tutor só usa aulas publicadas. Publique a aula para ela entrar
              no índice.
            </span>
          </>
        ) : indexacao.fase === "lendo" ? (
          <>
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            <span>Perguntando ao tutor</span>
          </>
        ) : indexacao.fase === "falhou" ? (
          <span className="font-bold text-destructive">
            Não conseguimos ler a situação no tutor: {indexacao.motivo}
          </span>
        ) : (
          <>
            <Badge
              variant={indexacao.situacao === "indexada" ? "sucesso" : "aviso"}
            >
              {indexacao.situacao === "indexada"
                ? "Indexada"
                : "Não confirmada"}
            </Badge>
            <span className="text-muted-foreground">
              {textoIndexacao[indexacao.situacao]}
            </span>
          </>
        )}
      </div>
    </section>
  );
}

function TelaAula() {
  const aula = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const { cursoId } = Route.useParams();
  const router = useRouter();
  const id = useId();
  const [titulo, setTitulo] = useState(aula.rascunho.titulo);
  const [duracao, setDuracao] = useState(String(aula.rascunho.duracaoMinutos));
  const [blocos, setBlocos] = useState<BlocoEmEdicao[]>(() =>
    aula.rascunho.blocos.map(emEdicao),
  );
  const [alterado, setAlterado] = useState(false);
  const [novoTipo, setNovoTipo] = useState<TipoBloco>("texto");
  const [ocupado, setOcupado] = useState<"salvando" | "publicando" | null>(
    null,
  );
  const [aviso, setAviso] = useState<string | null>(null);
  const situacao = situacaoConteudo(aula.rascunho, aula.publicada);

  const mudarBlocos = (novos: BlocoEmEdicao[]) => {
    setBlocos(novos);
    setAlterado(true);
  };
  const trocarBloco = (indice: number, bloco: BlocoEmEdicao) =>
    mudarBlocos(blocos.map((atual, i) => (i === indice ? bloco : atual)));
  const moverBloco = (indice: number, passo: -1 | 1) => {
    const destino = indice + passo;
    const atual = blocos[indice];
    const vizinho = blocos[destino];
    if (atual === undefined || vizinho === undefined) return;
    mudarBlocos(
      blocos.map((bloco, i) =>
        i === indice ? vizinho : i === destino ? atual : bloco,
      ),
    );
  };

  const salvar = async () => {
    const convertidos: BlocoAula[] = [];
    for (const [indice, bloco] of blocos.entries()) {
      const convertido = doContrato(bloco);
      if (typeof convertido === "string") {
        setAviso(
          `Bloco ${indice + 1} (${rotuloBloco[bloco.tipo]}): ${convertido}.`,
        );
        return;
      }
      convertidos.push(convertido);
    }
    if (convertidos.length === 0) {
      setAviso("A aula precisa de pelo menos um bloco.");
      return;
    }
    setOcupado("salvando");
    const resultado = await enviarFormulario(
      cliente.conteudoGestao.salvarRascunho({
        aulaId: aula.id,
        dados: dadosDaAula(
          aula.rascunho,
          titulo.trim(),
          Number(duracao),
          convertidos,
        ),
      }),
    );
    setOcupado(null);
    if (!resultado.ok) {
      setAviso(`Não conseguimos salvar: ${resultado.mensagem}`);
      return;
    }
    setAlterado(false);
    setAviso(
      "Rascunho salvo. O aluno vê a mudança quando a aula for publicada.",
    );
    await router.invalidate();
  };

  const publicar = async () => {
    setOcupado("publicando");
    const resultado = await enviarFormulario(
      cliente.conteudoGestao.publicarAula({ aulaId: aula.id }),
    );
    setOcupado(null);
    setAviso(
      resultado.ok
        ? "Aula publicada."
        : `Não conseguimos publicar: ${resultado.mensagem}`,
    );
    if (resultado.ok) await router.invalidate();
  };

  return (
    <div className="flex flex-col gap-8">
      <Link
        to="/plataforma/cursos/$cursoId"
        params={{ cursoId }}
        className="inline-flex min-h-11 w-fit items-center gap-2 pt-4 text-sm font-bold underline underline-offset-4"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Voltar ao curso
      </Link>
      <CabecalhoTela
        titulo={aula.rascunho.titulo}
        acao={<SeloSituacao situacao={situacao} />}
      >
        {aula.rascunho.tipo === "ao_vivo"
          ? `Aula ao vivo, ligada a ${aula.rascunho.encontro.titulo} (${formatarDiaEHora(aula.rascunho.encontro.inicio)}).`
          : `Aula de ${aula.rascunho.tipo === "video" ? "vídeo" : "texto"}, em blocos.`}
      </CabecalhoTela>

      <IndexacaoNoTutor aulaId={aula.id} versaoId={aula.versaoPublicadaId} />

      <Card className="grid gap-5 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-titulo`}>Título</Label>
          <Input
            id={`${id}-titulo`}
            value={titulo}
            onChange={(campo) => {
              setTitulo(campo.target.value);
              setAlterado(true);
            }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-duracao`}>Duração em minutos</Label>
          <Input
            id={`${id}-duracao`}
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={duracao}
            onChange={(campo) => {
              setDuracao(campo.target.value);
              setAlterado(true);
            }}
          />
        </div>
      </Card>

      <section className="flex flex-col gap-4" aria-labelledby="blocos">
        <h2 id="blocos" className="text-titulo-3">
          Blocos
        </h2>
        <ol className="flex flex-col gap-4">
          {blocos.map((bloco, indice) => (
            <Card asChild key={bloco.id}>
              <li>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 font-black">
                    <span className="text-muted-foreground">
                      {indice + 1} ·{" "}
                    </span>
                    {rotuloBloco[bloco.tipo]}
                  </p>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Subir o bloco ${indice + 1}`}
                    disabled={indice === 0}
                    onClick={() => moverBloco(indice, -1)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Descer o bloco ${indice + 1}`}
                    disabled={indice === blocos.length - 1}
                    onClick={() => moverBloco(indice, 1)}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Tirar o bloco ${indice + 1}`}
                    onClick={() =>
                      mudarBlocos(blocos.filter((_, i) => i !== indice))
                    }
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
                <CamposDoBloco
                  bloco={bloco}
                  aoMudar={(novo) => trocarBloco(indice, novo)}
                />
              </li>
            </Card>
          ))}
        </ol>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-novo`}>Novo bloco</Label>
            <select
              id={`${id}-novo`}
              className={classeSelecao}
              value={novoTipo}
              onChange={(campo) => {
                const tipo = tiposBloco.find(
                  (item) => item === campo.target.value,
                );
                if (tipo !== undefined) setNovoTipo(tipo);
              }}
            >
              {tiposBloco.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {rotuloBloco[tipo]}
                </option>
              ))}
            </select>
          </div>
          <Button
            variant="outline"
            onClick={() => mudarBlocos([...blocos, novoBloco(novoTipo)])}
          >
            <Plus aria-hidden />
            Adicionar
          </Button>
        </div>
      </section>

      <div className="sticky bottom-0 z-20 -mx-5 flex flex-wrap items-center gap-3 bg-background px-5 py-4 md:-mx-10 md:px-10">
        <Button
          disabled={ocupado !== null || !alterado}
          onClick={() => void salvar()}
        >
          {ocupado === "salvando" ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : null}
          Salvar rascunho
        </Button>
        <Button
          variant="outline"
          disabled={ocupado !== null || alterado || situacao === "publicado"}
          onClick={() => void publicar()}
        >
          {ocupado === "publicando" ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : null}
          Publicar aula
        </Button>
        <p role="status" className="text-sm font-bold">
          {alterado
            ? "Há mudanças não salvas. Salve antes de publicar."
            : aviso}
        </p>
      </div>
    </div>
  );
}
