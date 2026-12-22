import {
  documentoApoioIdSchema,
  versaoConteudoIdSchema,
  type AulaEditor,
  type CursoEditor,
  type DocumentoEditor,
  type Jornada,
  type JornadaId,
  type ModuloEditor,
  type PacoteContratado,
  type PublicacaoAtualAulaParaIndice,
  type PublicacaoAtualDocumentoParaIndice,
} from "@mind/contrato";

import { Data, Effect } from "effect";

import {
  carregarCatalogo,
  resumoNoModulo,
  type ArquivosConteudo,
  type AulaCatalogo,
  type Catalogo,
  type CursoCatalogo,
} from "./dados/catalogo";
import { textoRicoDe } from "./dados/markdown";

const tiposDocumento = new Map<string, DocumentoEditor["rascunho"]["tipo"]>([
  ["faq-da-plataforma", "faq"],
  ["glossario-dos-conceitos", "glossario"],
  ["politica-de-privacidade-em-linguagem-simples", "politica"],
  ["protocolo-de-crise", "protocolo_crise"],
]);

/** Um documento de apoio da semente que não segue o formato esperado. */
export class DocumentoSementeInvalidoMock extends Data.TaggedError(
  "DocumentoSementeInvalidoMock",
)<{ readonly caminho: string; readonly motivo: string }> {}

/** Os documentos de apoio da semente, lidos e convertidos em texto rico. */
const lerDocumentosSemente = (arquivos: ArquivosConteudo) =>
  Effect.forEach(
    [...arquivos].filter(
      ([caminho]) =>
        caminho.startsWith("documentos/") && caminho.endsWith(".md"),
    ),
    ([caminho, texto]) =>
      Effect.gen(function* () {
        const slug = caminho.slice("documentos/".length, -".md".length);
        const tipo = tiposDocumento.get(slug);
        if (tipo === undefined)
          return yield* Effect.fail(
            new DocumentoSementeInvalidoMock({ caminho, motivo: "sem tipo" }),
          );
        const partes = /^# (.+)\r?\n([\s\S]*)$/.exec(texto);
        const titulo = partes?.[1];
        const corpo = partes?.[2];
        if (titulo === undefined || corpo === undefined)
          return yield* Effect.fail(
            new DocumentoSementeInvalidoMock({ caminho, motivo: "sem título" }),
          );
        const conteudo = yield* textoRicoDe(corpo.replace(/^## /gm, "### "));
        return { slug, tipo, titulo, conteudo };
      }),
  );

/** Uma única origem autoral por composição; o catálogo é uma projeção publicada. */
export const criarAcervoMock = (
  arquivos: ArquivosConteudo,
  publicacoesAoVivo: Parameters<typeof carregarCatalogo>[1],
) =>
  Effect.gen(function* () {
    const semente = yield* carregarCatalogo(arquivos, publicacoesAoVivo);
    const documentosSemente = yield* lerDocumentosSemente(arquivos);
    return montarAcervoMock(semente, documentosSemente, publicacoesAoVivo);
  });

const montarAcervoMock = (
  semente: Effect.Success<ReturnType<typeof carregarCatalogo>>,
  documentosSemente: Effect.Success<ReturnType<typeof lerDocumentosSemente>>,
  publicacoesAoVivo: Parameters<typeof carregarCatalogo>[1],
) => {
  const aulasIniciais: PublicacaoAtualAulaParaIndice[] = [];
  const documentosIniciais: PublicacaoAtualDocumentoParaIndice[] = [];
  const jornadas = new Map(
    semente.jornadas.map((jornada) => [jornada.id, jornada]),
  );
  const cursos = new Map<CursoEditor["id"], CursoEditor>();
  const modulos = new Map<ModuloEditor["id"], ModuloEditor>();
  const aulas = new Map<AulaEditor["id"], AulaEditor>();
  const aulasPublicadasAtuais = new Map<
    AulaEditor["id"],
    AulaEditor["publicada"]
  >();
  const topologias = new Map<
    CursoEditor["id"],
    readonly {
      readonly modulo: ModuloEditor;
      readonly aulas: readonly {
        readonly id: AulaEditor["id"];
        readonly posicao: number;
      }[];
    }[]
  >();
  // O retrato parte dos módulos do curso e, para cada um, das aulas que
  // apontam para ele: percorre o que existe, sem procurar por id.
  const fotografarTopologia = (id: CursoEditor["id"]) => {
    topologias.set(
      id,
      [...modulos.values()]
        .filter((modulo) => modulo.cursoId === id)
        .sort((a, b) => a.posicao - b.posicao)
        .map((modulo) => ({
          modulo,
          aulas: [...aulas.values()]
            .filter((aula) => aula.moduloId === modulo.id)
            .sort((a, b) => a.posicao - b.posicao)
            .map(({ id, posicao }) => ({ id, posicao })),
        })),
    );
  };
  const versoes = new Map<
    ReturnType<typeof versaoConteudoIdSchema.parse>,
    NonNullable<AulaEditor["publicada"]>
  >();
  const documentos = new Map<DocumentoEditor["id"], DocumentoEditor>();
  const versoesDocs = new Map<
    ReturnType<typeof versaoConteudoIdSchema.parse>,
    {
      readonly id: DocumentoEditor["id"];
      readonly dados: DocumentoEditor["rascunho"];
    }
  >();
  const versoesPublicadasAulas = new Map<
    AulaEditor["id"],
    ReturnType<typeof versaoConteudoIdSchema.parse>
  >();
  const documentosPublicadosAtuais = new Map<
    DocumentoEditor["id"],
    ReturnType<typeof versaoConteudoIdSchema.parse>
  >();

  for (const { base, aulas: aulasCurso } of semente.cursos.values()) {
    const {
      id,
      totalAulas: _total,
      tipos: _tipos,
      modulos: _modulos,
      ...dados
    } = base;
    cursos.set(id, { id, rascunho: dados, publicado: dados });
    for (const modulo of base.modulos) {
      modulos.set(modulo.id, {
        id: modulo.id,
        cursoId: id,
        titulo: modulo.titulo,
        posicao: modulo.posicao,
      });
      const doModulo = aulasCurso.filter((aula) => aula.moduloId === modulo.id);
      for (const [indice, { publicada }] of doModulo.entries()) {
        // A aula ao vivo publica a versão que a agenda lhe deu; as demais, a
        // versão da semente. Percorre-se a publicação que existe.
        const versoesDaAula =
          publicada.tipo === "ao_vivo"
            ? publicacoesAoVivo
                .filter(({ aula }) => aula.id === publicada.id)
                .map(({ versaoId }) => versaoId)
            : [versaoConteudoIdSchema.parse(`semente-${publicada.id}`)];
        for (const versaoPublicadaId of versoesDaAula) {
          aulas.set(publicada.id, {
            id: publicada.id,
            moduloId: modulo.id,
            posicao: indice + 1,
            rascunho: publicada,
            publicada,
            versaoPublicadaId,
          });
          aulasPublicadasAtuais.set(publicada.id, publicada);
          versoesPublicadasAulas.set(publicada.id, versaoPublicadaId);
          versoes.set(versaoPublicadaId, publicada);
          aulasIniciais.push({
            aula: publicada,
            cursoId: id,
            jornadaId: dados.jornadaId,
            versaoId: versaoPublicadaId,
          });
        }
      }
    }
    fotografarTopologia(id);
  }

  for (const { slug, tipo, titulo, conteudo } of documentosSemente) {
    const id = documentoApoioIdSchema.parse(slug);
    const publicado = { tipo, titulo, conteudo };
    documentos.set(id, { id, rascunho: publicado, publicado });
    const versaoId = versaoConteudoIdSchema.parse(`semente-${id}`);
    versoesDocs.set(versaoId, {
      id,
      dados: publicado,
    });
    documentosPublicadosAtuais.set(id, versaoId);
    documentosIniciais.push({ versaoId, documento: { id, ...publicado } });
  }

  let publicado = semente;
  const catalogo: Catalogo = {
    get jornadas() {
      return publicado.jornadas;
    },
    get cursos() {
      return publicado.cursos;
    },
    get cursosPorSlug() {
      return publicado.cursosPorSlug;
    },
    get aulas() {
      return publicado.aulas;
    },
  };

  const atualizarPublicados = () => {
    const jornadasPublicadas: readonly Jornada[] = [...jornadas.values()];
    const cursosPublicados = new Map<CursoEditor["id"], CursoCatalogo>();
    const cursosPorSlug = new Map<string, CursoCatalogo>();
    const aulasPublicadas = new Map<AulaEditor["id"], AulaCatalogo>();
    // Entra no catálogo o curso publicado junto do retrato da topologia que
    // existe para ele; a junção percorre os retratos em vez de procurar.
    const publicaveis = [...cursos.values()].flatMap((curso, posicao) => {
      const dados = curso.publicado;
      if (dados === null) return [];
      return [...topologias]
        .filter(([cursoId]) => cursoId === curso.id)
        .map(([, topologia]) => ({ curso, dados, posicao, topologia }));
    });
    for (const { curso, dados, posicao, topologia } of publicaveis) {
      const cursoOriginal = semente.cursos.get(curso.id);
      const slug = cursoOriginal === undefined ? curso.id : cursoOriginal.slug;
      const ordemNaJornada =
        cursoOriginal === undefined
          ? semente.cursos.size + posicao + 1
          : cursoOriginal.ordemNaJornada;
      const listaAulas: AulaCatalogo[] = [];
      const listaModulos: CursoCatalogo["base"]["modulos"][number][] = [];

      for (const { modulo, aulas: membros } of topologia) {
        const resumos: ReturnType<typeof resumoNoModulo>[] = [];
        // Cada membro do retrato entra com a publicação atual que existe para
        // ele; aula ainda não publicada fica de fora.
        const publicadas = membros.flatMap(({ id: membroId }) =>
          [...aulasPublicadasAtuais].flatMap(([aulaId, publicada]) =>
            aulaId === membroId && publicada !== null ? [publicada] : [],
          ),
        );
        for (const publicada of publicadas) {
          const { id, tipo, titulo, duracaoMinutos } = publicada;
          const original = semente.aulas.get(id);
          const video = publicada.blocos.find(
            (bloco) => bloco.tipo === "video",
          );
          const videoOriginal = original?.publicada.blocos.find(
            (bloco) => bloco.tipo === "video",
          );
          // O roteiro do seed só descreve a mesma mídia; nunca se infere transcrição nova.
          const roteiro =
            original !== undefined &&
            video !== undefined &&
            videoOriginal !== undefined &&
            video.id === videoOriginal.id &&
            video.arquivoId === videoOriginal.arquivoId &&
            video.legendaId === videoOriginal.legendaId &&
            video.duracaoSegundos === videoOriginal.duracaoSegundos
              ? original.roteiro
              : [];
          const resumo = { id, tipo, titulo, duracaoMinutos };
          const projetada: AulaCatalogo = {
            slug: original === undefined ? id : original.slug,
            publicada,
            resumo,
            cursoId: curso.id,
            cursoSlug: slug,
            moduloId: modulo.id,
            moduloTitulo: modulo.titulo,
            moduloPosicao: modulo.posicao,
            posicaoNoCurso: listaAulas.length,
            roteiro,
          };
          listaAulas.push(projetada);
          aulasPublicadas.set(id, projetada);
          resumos.push(resumoNoModulo(projetada));
        }
        if (resumos.length > 0) {
          listaModulos.push({
            id: modulo.id,
            titulo: modulo.titulo,
            posicao: modulo.posicao,
            aulas: resumos,
          });
        }
      }

      if (listaAulas.length === 0) continue;
      const projetado: CursoCatalogo = {
        slug,
        ordemNaJornada,
        aulas: listaAulas,
        base: {
          id: curso.id,
          ...dados,
          totalAulas: listaAulas.length,
          tipos: [...new Set(listaAulas.map(({ resumo }) => resumo.tipo))],
          modulos: listaModulos,
        },
      };
      cursosPublicados.set(curso.id, projetado);
      cursosPorSlug.set(slug, projetado);
    }
    publicado = {
      jornadas: jornadasPublicadas,
      cursos: cursosPublicados,
      cursosPorSlug,
      aulas: aulasPublicadas,
    };
  };

  const documentosPublicados = () =>
    [...documentos.values()].flatMap(({ id, publicado }) =>
      publicado === null ? [] : [{ id, ...publicado }],
    );

  const cursosPublicadosDaJornada = (
    pacote: PacoteContratado,
    jornadaId: JornadaId,
  ) =>
    [...cursos.values()]
      .filter(
        (curso) =>
          curso.publicado !== null &&
          curso.publicado.jornadaId === jornadaId &&
          (pacote.jornadas.includes(jornadaId) ||
            pacote.cursos.includes(curso.id)),
      )
      .map((curso) => curso.id)
      .sort();

  return {
    publicacoesIniciais: {
      aulas: aulasIniciais,
      documentos: documentosIniciais,
    },
    catalogo,
    jornadas,
    cursos,
    modulos,
    aulas,
    aulasPublicadasAtuais,
    versoesPublicadasAulas,
    documentosPublicadosAtuais,
    fotografarTopologia,
    apagarTopologia: (id: CursoEditor["id"]) => topologias.delete(id),
    versoes,
    documentos,
    versoesDocs,
    atualizarPublicados,
    documentosPublicados,
    cursosPublicadosDaJornada,
  };
};

export type AcervoMock = ReturnType<typeof montarAcervoMock>;
