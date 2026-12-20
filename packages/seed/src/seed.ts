import {
  carregarCatalogo,
  empresasIniciais,
  lerDocumentosAutorais,
} from "@mind/mock";
import type {
  AulaId,
  CursoId,
  DocumentoApoioId,
  JornadaId,
} from "@mind/contrato";
import { criarClienteSeedLocal } from "@mind/servidor/seed-local";
import { montarManifestoConteudoDemonstracao } from "./manifesto";
import {
  materializarConteudoDemonstracao,
  materializarEmpresasDemonstracao,
  materializarEventosDemonstracao,
  type ConteudoDemonstracaoParaRotas,
} from "./rotas-demonstracao";

const raiz = new URL("../conteudo/", import.meta.url);
const caminhos = [
  ...new Bun.Glob("**/*.md").scanSync({ cwd: Bun.fileURLToPath(raiz) }),
].sort();
const arquivos = new Map(
  await Promise.all(
    caminhos.map(async (caminho): Promise<[string, string]> => [
      caminho,
      await Bun.file(new URL(caminho, raiz)).text(),
    ]),
  ),
);
montarManifestoConteudoDemonstracao(arquivos);
const catalogo = carregarCatalogo(arquivos);
const documentosAutorais = lerDocumentosAutorais(arquivos);
const videosPendentes = [...catalogo.aulas.values()]
  .filter(({ publicada }) => publicada.tipo === "video")
  .map(({ slug }) => slug);
const dados: ConteudoDemonstracaoParaRotas = {
  jornadas: catalogo.jornadas.map(({ id, ...dadosJornada }) => ({
    dados: dadosJornada,
    cursos: [...catalogo.cursos.values()]
      .filter(({ base }) => base.jornadaId === id)
      .map(({ base, aulas }) => ({
        dados: {
          titulo: base.titulo,
          subtitulo: base.subtitulo,
          descricao: base.descricao,
          objetivos: base.objetivos,
          duracaoMinutos: base.duracaoMinutos,
        },
        modulos: base.modulos.map(({ id: moduloId, titulo }) => ({
          dados: { titulo },
          aulas: aulas
            .filter((aula) => aula.moduloId === moduloId)
            .flatMap(({ publicada }) => {
              if (publicada.tipo !== "texto") return [];
              const { id: _aulaId, ...aula } = publicada;
              return [aula];
            }),
        })),
      })),
  })),
  documentos: documentosAutorais.map(({ dados }) => dados),
};

const cliente = criarClienteSeedLocal();
const conteudo = await materializarConteudoDemonstracao(
  cliente.conteudoGestao,
  dados,
);
const buscar = <V>(indice: ReadonlyMap<string, V>, chave: string): V => {
  const item = indice.get(chave);
  if (item === undefined) throw new Error(`O seed não materializou: ${chave}`);
  return item;
};
const jornadaReal = (id: JornadaId) => {
  const jornada = catalogo.jornadas.find((item) => item.id === id);
  if (jornada === undefined)
    throw new Error(`Jornada de demonstração ausente: ${id}`);
  return {
    nome: jornada.nome,
    pilar: jornada.pilar,
    id: buscar(conteudo.jornadas, jornada.nome),
  };
};

const cursoReal = (id: CursoId) => {
  const curso = buscar(catalogo.cursos, id);
  const jornada = jornadaReal(curso.base.jornadaId);
  return {
    curso,
    jornadaId: jornada.id,
    chave: `${jornada.nome}/${curso.base.titulo}`,
    id: buscar(conteudo.cursos, `${jornada.nome}/${curso.base.titulo}`),
  };
};

// Os casos do Tutor usam o nome do arquivo, não o ID do catálogo do mock.
const conteudoPorReferencia = {
  aulas: Object.fromEntries<AulaId>(
    [...catalogo.cursos.values()].flatMap(({ base, aulas }) => {
      const { pilar, nome } = jornadaReal(base.jornadaId);
      return aulas.flatMap<readonly [string, AulaId]>(
        ({ publicada, slug, moduloTitulo }) =>
          publicada.tipo === "texto"
            ? [
                [
                  `${pilar}-${slug}`,
                  buscar(
                    conteudo.aulas,
                    `${nome}/${base.titulo}/${moduloTitulo}/${publicada.titulo}`,
                  ),
                ],
              ]
            : [],
      );
    }),
  ),
  documentos: Object.fromEntries<DocumentoApoioId>(
    documentosAutorais.map(({ slug, dados }) => [
      slug,
      buscar(conteudo.documentos, dados.tipo),
    ]),
  ),
};

const empresas = await materializarEmpresasDemonstracao(
  cliente.empresas,
  empresasIniciais.map(({ id: _id, pacote, ...empresa }) => ({
    ...empresa,
    pacote: {
      jornadas: pacote.jornadas.map((id) => jornadaReal(id).id),
      cursos: pacote.cursos.map((id) => cursoReal(id).id),
    },
  })),
);

// Datas e vínculos fixos. Rodar de novo não remarca eventos nem recria sessões.
const cenarios = [
  { empresa: "Lumen Energia", curso: "conversas-dificeis", dia: 11 },
  {
    empresa: "Ponte Seguros",
    curso: "riscos-psicossociais-no-trabalho",
    dia: 12,
  },
];
const eventos = await materializarEventosDemonstracao(
  () => cliente.eventosAoVivo,
  cenarios.map(({ empresa, curso: slug, dia }) => {
    const alvo = empresas.find(({ nome }) => nome === empresa);
    if (alvo === undefined)
      throw new Error(`Empresa do evento ausente: ${empresa}`);
    const {
      curso,
      jornadaId,
      chave,
      id: cursoId,
    } = cursoReal(buscar(catalogo.cursosPorSlug, slug).base.id);
    const aula = curso.aulas.find(
      ({ publicada }) => publicada.tipo === "texto",
    );
    if (aula === undefined)
      throw new Error(`Aula de texto do evento ausente: ${slug}`);
    const aulaId = buscar(
      conteudo.aulas,
      `${chave}/${aula.moduloTitulo}/${aula.resumo.titulo}`,
    );
    const inicio = `2027-01-${dia}T14:00:00.000Z`;
    const fim = `2027-01-${dia}T15:00:00.000Z`;
    return {
      evento: {
        empresaId: alvo.id,
        titulo: `Oficina: ${curso.base.titulo}`,
        modalidade: "presencial",
        local: `Sala de treinamento · ${empresa}`,
        inicio,
        duracaoMinutos: 60,
        jornadaId,
      },
      sessoes: [
        {
          titulo: `Prática: ${curso.base.titulo}`,
          modalidade: "presencial",
          sala: "Treinamento",
          link: null,
          inicio,
          fim,
          jornadaId,
          cursoId,
          aulaId,
        },
      ],
    };
  }),
);
console.log(
  JSON.stringify(
    {
      banco: "mind_cms_issue_26",
      empresas: empresas.map(({ id }) => id),
      jornadas: [...conteudo.jornadas.values()],
      cursos: [...conteudo.cursos.values()],
      aulas: [...conteudo.aulas.values()],
      documentos: [...conteudo.documentos.values()],
      eventos: eventos.map(({ evento, sessoes }) => ({
        id: evento.id,
        sessoes: sessoes.map(({ id }) => id),
      })),
      conteudoPorReferencia,
      videosPendentes,
      naoExecutado: [
        "contas e sessões",
        "progresso",
        "bem-estar persistente",
        "mídia",
        "embeddings",
        "fila",
      ],
    },
    null,
    2,
  ),
);
