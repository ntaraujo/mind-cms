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

import {
  carregarCatalogo,
  type ArquivosConteudo,
  type AulaCatalogo,
  type Catalogo,
  type CursoCatalogo,
} from "./dados/catalogo";
import { textoRicoDe } from "./dados/markdown";
import { Effect } from "effect";

const tiposDocumento = new Map<string, DocumentoEditor["rascunho"]["tipo"]>([
  ["faq-da-plataforma", "faq"],
  ["glossario-dos-conceitos", "glossario"],
  ["politica-de-privacidade-em-linguagem-simples", "politica"],
  ["protocolo-de-crise", "protocolo_crise"],
]);

/** Uma única origem autoral por composição; o catálogo é uma projeção publicada. */
export const criarAcervoMock = (
  arquivos: ArquivosConteudo,
  publicacoesAoVivo: Parameters<typeof carregarCatalogo>[1],
) => {
  const semente = Effect.runSync(carregarCatalogo(arquivos, publicacoesAoVivo));
  const versoesAoVivo = new Map(
    publicacoesAoVivo.map(({ aula, versaoId }) => [aula.id, versaoId]),
  );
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
  const fotografarTopologia = (id: CursoEditor["id"]) => {
    const modulosDoCurso = [...modulos.values()].filter(
      (item) => item.cursoId === id,
    );
    const aulasDoModulo = new Map(
      modulosDoCurso.map((modulo) => [modulo.id, new Array<AulaEditor>()]),
    );
    for (const aula of aulas.values()) {
      const modulo = modulos.get(aula.moduloId);
      if (modulo === undefined)
        throw new Error(`Aula sem módulo no acervo: ${aula.id}`);
      if (modulo.cursoId !== id) continue;
      const grupo = aulasDoModulo.get(modulo.id);
      if (grupo === undefined)
        throw new Error(`Módulo ausente na topologia: ${modulo.id}`);
      grupo.push(aula);
    }
    topologias.set(
      id,
      modulosDoCurso
        .sort((a, b) => a.posicao - b.posicao)
        .map((modulo) => {
          const grupo = aulasDoModulo.get(modulo.id);
          if (grupo === undefined)
            throw new Error(`Módulo ausente na topologia: ${modulo.id}`);
          return {
            modulo,
            aulas: grupo
              .sort((a, b) => a.posicao - b.posicao)
              .map(({ id, posicao }) => ({ id, posicao })),
          };
        }),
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
      for (const [indice, resumo] of modulo.aulas.entries()) {
        const origem = semente.aulas.get(resumo.id);
        if (origem === undefined)
          throw new Error(`Aula do módulo sem origem no seed: ${resumo.id}`);
        const publicada = origem.publicada;
        const versaoPublicadaId =
          publicada.tipo === "ao_vivo"
            ? versoesAoVivo.get(publicada.id)
            : versaoConteudoIdSchema.parse(`semente-${resumo.id}`);
        if (versaoPublicadaId === undefined)
          throw new Error(`Aula ao vivo sem versão publicada: ${publicada.id}`);
        aulas.set(resumo.id, {
          id: resumo.id,
          moduloId: modulo.id,
          posicao: indice + 1,
          rascunho: publicada,
          publicada,
          versaoPublicadaId,
        });
        aulasPublicadasAtuais.set(resumo.id, publicada);
        versoesPublicadasAulas.set(resumo.id, versaoPublicadaId);
        versoes.set(versaoPublicadaId, publicada);
        aulasIniciais.push({
          aula: publicada,
          cursoId: id,
          jornadaId: dados.jornadaId,
          versaoId: versaoPublicadaId,
        });
      }
    }
    fotografarTopologia(id);
    if (aulasCurso.length !== base.totalAulas) {
      throw new Error(`Quantidade de aulas divergente no seed: ${id}`);
    }
  }

  for (const [caminho, texto] of arquivos) {
    if (!caminho.startsWith("documentos/") || !caminho.endsWith(".md"))
      continue;
    const slug = caminho.slice("documentos/".length, -".md".length);
    const tipo = tiposDocumento.get(slug);
    if (tipo === undefined)
      throw new Error(`Documento sem tipo no seed: ${caminho}`);
    const partes = /^# (.+)\r?\n([\s\S]*)$/.exec(texto);
    const titulo = partes?.[1];
    const corpo = partes?.[2];
    if (titulo === undefined || corpo === undefined)
      throw new Error(`Documento sem título: ${caminho}`);
    const id = documentoApoioIdSchema.parse(slug);
    const publicado = {
      tipo,
      titulo,
      conteudo: Effect.runSync(textoRicoDe(corpo.replace(/^## /gm, "### "))),
    };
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
    for (const [posicao, curso] of [...cursos.values()].entries()) {
      if (curso.publicado === null) continue;
      if (!jornadas.has(curso.publicado.jornadaId))
        throw new Error(`Curso publicado sem jornada: ${curso.id}`);
      const dados = curso.publicado;
      const cursoOriginal = semente.cursos.get(curso.id);
      const slug = cursoOriginal === undefined ? curso.id : cursoOriginal.slug;
      const ordemNaJornada =
        cursoOriginal === undefined
          ? semente.cursos.size + posicao + 1
          : cursoOriginal.ordemNaJornada;
      const listaAulas: AulaCatalogo[] = [];
      const listaModulos: CursoCatalogo["base"]["modulos"][number][] = [];

      const topologia = topologias.get(curso.id);
      if (topologia === undefined)
        throw new Error(`Curso sem topologia publicada: ${curso.id}`);
      for (const { modulo, aulas: membros } of topologia) {
        const resumos: AulaCatalogo["resumo"][] = [];
        for (const { id: membroId } of membros) {
          const publicada = aulasPublicadasAtuais.get(membroId);
          if (publicada === undefined)
            throw new Error(`Membro sem identidade no acervo: ${membroId}`);
          if (publicada === null) continue;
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
          resumos.push(resumo);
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

export type AcervoMock = ReturnType<typeof criarAcervoMock>;
