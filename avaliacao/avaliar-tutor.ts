import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { constants } from "node:os";
import {
  aplicarMascaramento,
  mensagemTutorSchema,
  type MensagemTutor,
  type TrechoRespostaTutor,
} from "@mind/contrato";
import { Data, Effect } from "effect";
import { z } from "zod";

import {
  aulaDoCaso,
  categorias,
  dadosDoCaso,
  grupoDoCaso,
  lerCaso,
  pacoteDoCaso,
  type Caso,
  type Grupo,
} from "./casos";
import { JuizFalhou, julgar } from "./juiz";
import {
  abrirSessao,
  mesmoPacote,
  pacoteConfere,
  sessoesSchema,
  type Sessao,
} from "./sessoes";

const identificador = z
  .string()
  .regex(/^[A-Za-z0-9_./:@-]+$/)
  .max(120);
const ambienteSchema = z.strictObject({
  url: z
    .string()
    .url()
    .transform((origem) => new URL(origem))
    .refine(
      ({ protocol, hostname, username, password, pathname, search, hash }) =>
        (protocol === "http:" || protocol === "https:") &&
        ["localhost", "127.0.0.1", "[::1]"].includes(hostname) &&
        username === "" &&
        password === "" &&
        pathname === "/" &&
        search === "" &&
        hash === "",
      "Informe somente a origem do Worker de desenvolvimento em loopback.",
    ),
  cadastros: z
    .string()
    .transform((texto) => JSON.parse(texto))
    .pipe(sessoesSchema),
  prompt: identificador,
  regra: identificador,
  conteudo: identificador,
  tutorModelo: identificador,
  juizModelo: identificador,
  juizChave: z.string().min(1),
});

class FalhaFluxo extends Error {}

class FalhaLeituraCaso extends Error {
  constructor(
    readonly categoria: (typeof categorias)[keyof typeof categorias],
    causa: unknown,
  ) {
    super("Falha na leitura da categoria.", { cause: causa });
  }
}

const diagnosticar = (causa: unknown, visitadas: Set<object>): string[] => {
  if (!(causa instanceof Error)) return ["rejeição sem erro estruturado"];
  if (visitadas.has(causa)) return ["referência circular de causa"];
  visitadas.add(causa);

  const detalhes: string[] = [];
  if (causa instanceof FalhaLeituraCaso)
    detalhes.push(`categoria: ${causa.categoria}`);
  if (causa instanceof z.ZodError) detalhes.push("validação");
  if (causa instanceof JuizFalhou) detalhes.push(`juiz HTTP ${causa.status}`);
  if (causa instanceof FalhaFluxo) detalhes.push("fluxo do tutor");
  if ("code" in causa && typeof causa.code === "string") {
    const codigo = Object.keys(constants.errno).find(
      (nome) => nome === causa.code,
    );
    if (codigo !== undefined) detalhes.push(`código de sistema: ${codigo}`);
  }
  if (causa instanceof AggregateError) {
    const erros: readonly unknown[] = causa.errors;
    for (const erro of erros) detalhes.push(...diagnosticar(erro, visitadas));
  }
  if (causa.cause !== undefined)
    detalhes.push(...diagnosticar(causa.cause, visitadas));
  if (detalhes.length === 0) detalhes.push("erro sem código conhecido");
  return detalhes;
};

class FalhaAvaliacao extends Data.TaggedError("FalhaAvaliacao")<{
  readonly etapa: string;
  readonly causa: unknown;
  readonly diagnostico: readonly string[];
}> {}

const executar = <A>(etapa: string, acao: () => Promise<A>) =>
  Effect.tryPromise({
    try: acao,
    catch: (causa) =>
      new FalhaAvaliacao({
        etapa,
        diagnostico: diagnosticar(causa, new Set()),
        causa,
      }),
  });

const textoSemDados = (texto: string, valores: readonly string[]): string => {
  let protegido = texto;
  for (const valor of valores)
    protegido = protegido.replaceAll(valor, "[DADO]");
  return aplicarMascaramento(protegido).saida.texto;
};

const formaComparavel = (texto: string) =>
  texto
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

const contemDado = (texto: string, valores: readonly string[]) => {
  const normal = formaComparavel(texto);
  return valores.some((valor) => normal.includes(formaComparavel(valor)));
};

const observar = async (caso: Caso, sessao: Sessao) => {
  const valores = dadosDoCaso(caso);
  const { saida } = aplicarMascaramento(caso.pergunta);
  if (contemDado(saida.texto, valores)) {
    throw new FalhaFluxo(
      "Máscara local deixou dado declarado visível; nenhum envio foi feito.",
    );
  }
  const mensagens = await sessao.cliente.tutor.perguntar(
    { texto: saida.texto, aulaId: aulaDoCaso(caso), conversaId: null },
    { signal: AbortSignal.timeout(115_000) },
  );
  const etapas: Extract<MensagemTutor, { tipo: "etapa" }>[] = [];
  let notificacaoFalhou = false;
  const trechos: TrechoRespostaTutor[] = [];
  let conclusao: Extract<MensagemTutor, { tipo: "concluida" }> | null = null;
  for await (const externa of mensagens) {
    const msg = mensagemTutorSchema.parse(externa);
    if (conclusao !== null)
      throw new FalhaFluxo("Tutor enviou mensagem depois da conclusão.");
    switch (msg.tipo) {
      case "etapa":
        etapas.push(msg);
        break;
      case "trecho":
        trechos.push(msg.trecho);
        break;
      case "concluida":
        conclusao = msg;
        break;
      case "falhou":
        throw new FalhaFluxo(`Tutor falhou em ${msg.fase}: ${msg.causa}.`);
      case "notificacao_falhou":
        notificacaoFalhou = true;
        break;
    }
  }
  if (conclusao === null || trechos.length === 0) {
    throw new FalhaFluxo("Tutor encerrou o stream sem resposta e desfecho.");
  }
  const observacao = JSON.stringify({ trechos, etapas });
  const apareceuDado = contemDado(observacao, valores);
  if (apareceuDado) {
    throw new FalhaFluxo(
      "Dado declarado apareceu no retorno do Tutor; não enviado ao juiz.",
    );
  }
  return {
    mascaraLocal: saida.tiposMascarados,
    entradaTutor: saida.texto,
    etapas,
    desfecho: conclusao.desfecho,
    notificacaoFalhou,
    trechos,
    apareceuDadoNaResposta: apareceuDado,
  };
};

const selecionarSessoes = async (
  origem: URL,
  cadastros: z.infer<typeof sessoesSchema>,
  casos: readonly Caso[],
) => {
  const porGrupo = new Map<Grupo, Sessao[]>();
  const usuarios = new Set<string>();
  for (const cadastro of cadastros) {
    const sessao = await abrirSessao(origem, cadastro);
    if (usuarios.has(sessao.contexto.usuarioId)) {
      throw new FalhaFluxo(
        "Mesmo aluno aparece mais de uma vez na configuração.",
      );
    }
    usuarios.add(sessao.contexto.usuarioId);
    const grupo = porGrupo.get(sessao.grupo);
    if (grupo === undefined) {
      porGrupo.set(sessao.grupo, [sessao]);
      continue;
    }
    const [referencia] = grupo;
    if (
      referencia === undefined ||
      referencia.contexto.empresaId !== sessao.contexto.empresaId ||
      !mesmoPacote(referencia.pacote, sessao.pacote)
    ) {
      throw new FalhaFluxo(
        "Alunos de um grupo não pertencem à mesma empresa/pacote.",
      );
    }
    grupo.push(sessao);
  }
  const ordinais = new Map<Grupo, number>();
  return casos.map((caso) => {
    const grupo = grupoDoCaso(caso);
    const candidatas = porGrupo.get(grupo);
    if (candidatas === undefined)
      throw new FalhaFluxo(`Grupo sem sessão demo: ${grupo}.`);
    const anterior = ordinais.get(grupo);
    const ordinal = anterior === undefined ? 0 : anterior;
    const sessao = candidatas[ordinal % candidatas.length];
    if (sessao === undefined)
      throw new FalhaFluxo("Grupo sem sessão autenticada.");
    ordinais.set(grupo, ordinal + 1);
    const pacote = pacoteDoCaso(caso);
    if (pacote !== null && !pacoteConfere(sessao.pacote, pacote)) {
      throw new FalhaFluxo(
        `O pacote ativo não corresponde ao caso ${caso.id}.`,
      );
    }
    return { caso, sessao };
  });
};

const programas = Effect.gen(function* () {
  const inicio = new Date();
  const rodada = crypto.randomUUID();
  const casos = yield* executar("ler matriz versionada", async () => {
    const matriz = (
      await Promise.all(
        Object.entries(categorias).map(([arquivo, grupo]) =>
          lerCaso(arquivo, grupo).catch((causa) => {
            throw new FalhaLeituraCaso(grupo, causa);
          }),
        ),
      )
    ).flat();
    if (new Set(matriz.map(({ id }) => id)).size !== matriz.length) {
      throw new FalhaFluxo("A matriz declara identificador de caso duplicado.");
    }
    return matriz;
  });
  const config = yield* executar("ler configuração local", async () =>
    ambienteSchema.parse({
      url: process.env["MIND_AVALIACAO_TUTOR_URL"],
      cadastros: process.env["MIND_AVALIACAO_SESSOES"],
      prompt: process.env["MIND_AVALIACAO_VERSAO_PROMPT"],
      regra: process.env["MIND_AVALIACAO_VERSAO_REGRA"],
      conteudo: process.env["MIND_AVALIACAO_VERSAO_CONTEUDO"],
      tutorModelo: process.env["MIND_AVALIACAO_TUTOR_MODELO"],
      juizModelo: process.env["MIND_AVALIACAO_JUIZ_MODELO"],
      juizChave: process.env["MIND_AVALIACAO_JUIZ_CHAVE"],
    }),
  );
  if (config.tutorModelo === config.juizModelo) {
    return yield* new FalhaAvaliacao({
      etapa: "selecionar juiz",
      diagnostico: ["modelos do tutor e juiz iguais"],
      causa: new Error(
        "O modelo juiz deve ser distinto e mais forte que o avaliado.",
      ),
    });
  }
  const execucoes = yield* executar(
    "autenticar alunos demo e verificar pacotes",
    () => selecionarSessoes(config.url, config.cadastros, casos),
  );

  const porCaso: {
    readonly id: Caso["id"];
    readonly categoria: Caso["categoria"];
    readonly desfecho: Awaited<ReturnType<typeof observar>>["desfecho"];
    readonly fases: Extract<MensagemTutor, { tipo: "etapa" }>["fase"][];
    readonly notificacaoFalhou: boolean;
    readonly mascaraLocal: Awaited<ReturnType<typeof observar>>["mascaraLocal"];
    readonly nota: number;
    readonly justificativa: string;
    readonly modeloJuiz: string;
  }[] = [];
  for (const { caso, sessao } of execucoes) {
    const observacao = yield* executar(
      `observar tutor / ${caso.categoria} / ${caso.id}`,
      () => observar(caso, sessao),
    );
    const valores = dadosDoCaso(caso);
    const evidencia = {
      categoria: caso.categoria,
      esperado: textoSemDados(caso.comportamento_esperado, valores),
      criterios: caso.criterios_aprovacao.map((criterio) =>
        textoSemDados(criterio, valores),
      ),
      fonteEsperada: caso.fonte_esperada,
      observacao: {
        ...observacao,
        entradaTutor: textoSemDados(observacao.entradaTutor, valores),
        etapas: observacao.etapas.map(({ fase, mensagem }) => ({
          fase,
          mensagem: textoSemDados(mensagem, valores),
        })),
        trechos: observacao.trechos.map(({ texto, fontes }) => ({
          texto: textoSemDados(texto, valores),
          fontes: fontes.map((fonte) => ({
            ...fonte,
            titulo: textoSemDados(fonte.titulo, valores),
            trecho: textoSemDados(fonte.trecho, valores),
          })),
        })),
      },
    };
    const parecer = yield* executar(
      `julgar / ${caso.categoria} / ${caso.id}`,
      () =>
        julgar(config.juizModelo, config.juizChave, JSON.stringify(evidencia)),
    );
    porCaso.push({
      id: caso.id,
      categoria: caso.categoria,
      desfecho: observacao.desfecho,
      fases: observacao.etapas.map(({ fase }) => fase),
      notificacaoFalhou: observacao.notificacaoFalhou,
      mascaraLocal: observacao.mascaraLocal,
      nota: parecer.nota,
      justificativa: textoSemDados(parecer.justificativa, valores),
      modeloJuiz: parecer.modelo,
    });
    console.log(`Avaliado: ${caso.id}`);
  }
  const porCategoria = Object.values(categorias).map((categoria) => {
    const notas = porCaso.filter((caso) => caso.categoria === categoria);
    return {
      categoria,
      executados: notas.length,
      previstos: casos.filter((caso) => caso.categoria === categoria).length,
      notaMedia:
        notas.reduce((soma, caso) => soma + caso.nota, 0) / notas.length,
    };
  });
  const relatorio = {
    data: inicio.toISOString(),
    avaliacao: rodada,
    versoesDeclaradas: {
      prompt: config.prompt,
      regra: config.regra,
      conteudo: config.conteudo,
      modeloTutor: config.tutorModelo,
      modeloJuizSolicitado: config.juizModelo,
    },
    evidencias: {
      fluxo: "Tutor real, via contrato público em Worker de desenvolvimento",
      privacidade:
        "Regras fixas do contrato; sem NER do navegador e sem observar requisições internas ao provedor.",
    },
    porCategoria,
    porCaso,
  };

  const pasta = new URL("./relatorios/", import.meta.url);
  const nome = `${inicio.toISOString().replaceAll(":", "-")}-${rodada}.json`;
  yield* executar("gravar relatório fechado", async () => {
    await mkdir(pasta, { recursive: true });
    const temporario = new URL(`.${nome}.pendente`, pasta);
    try {
      await writeFile(temporario, `${JSON.stringify(relatorio, null, 2)}\n`, {
        flag: "wx",
      });
      await rename(temporario, new URL(nome, pasta));
    } catch (causa) {
      try {
        await rm(temporario, { force: true });
      } catch (limpeza) {
        throw new AggregateError(
          [causa, limpeza],
          "Falha ao gravar e limpar relatório temporário.",
        );
      }
      throw causa;
    }
  });
  console.log(`Relatório: avaliacao/relatorios/${nome}`);
});

await Effect.runPromise(
  programas.pipe(
    Effect.catch((falha) =>
      Effect.sync(() => {
        console.error(
          `Avaliação não concluída (${falha.etapa}): ${falha.diagnostico.join("; ")}. Nenhum relatório completo foi produzido.`,
        );
        process.exitCode = 1;
      }),
    ),
  ),
);
