import { writeSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { constants } from "node:os";
import { join } from "node:path";
import { setTimeout as aguardar } from "node:timers/promises";
import { ORPCError } from "@orpc/client";
import {
  aplicarMascaramento,
  coletaAvaliacaoSchema,
  evidenciaAgenteSchema,
  type ColetaAvaliacao,
  leituraRelatorioTutorSchema,
  causaFalhaTutorSchema,
  faseTutorSchema,
  type MensagemTutor,
  type CasoAvaliadoTutor,
  type LeituraRelatorioTutor,
  referenciaParecerSchema,
  type RelatorioAvaliacaoTutor,
  type TrechoRespostaTutor,
} from "@mind/contrato";
import { Data, Effect } from "effect";
import { z } from "zod";

import {
  aulaDoCaso,
  categorias,
  CategoriaInconsistente,
  chavesDoCaso,
  dadosDoCaso,
  grupoDoCaso,
  lerCaso,
  pacoteDoCaso,
  type Caso,
  type Grupo,
} from "./casos";
import { lerParecer, tarefaDoAgente, ParecerInvalido } from "./juiz";
import {
  abrirColeta,
  arquivoParecer,
  concluirColeta,
  FalhaRodada,
  iniciarRodada,
  pastaRodada,
  resumoMatriz,
  salvarCaso,
} from "./rodada";
import {
  abrirSessao,
  pacoteConfere,
  sessoesSchema,
  SessaoInvalida,
  type Sessao,
} from "./sessoes";

const identificador =
  coletaAvaliacaoSchema.shape.versoesDeclaradas.shape.modeloTutor;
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
  cadastros: z.string().min(1),
  prompt: identificador,
  regra: identificador,
  conteudo: identificador,
  tutorModelo: identificador,
});

class FalhaFluxo extends Error {
  constructor(
    readonly motivo:
      | "Tutor enviou mensagem depois da conclusão."
      | "Tutor encerrou o stream sem resposta e desfecho."
      | "Mesmo aluno aparece mais de uma vez na configuração."
      | "Alunos de um grupo não pertencem à mesma empresa."
      | "Grupo sem sessão demo."
      | "Grupo sem sessão autenticada."
      | "O pacote ativo não corresponde ao caso."
      | "A evidência ainda contém dado protegido."
      | "A matriz declara identificador de caso duplicado.",
  ) {
    super(motivo);
  }
}

class FalhaTutor extends Error {
  constructor(readonly falha: Extract<MensagemTutor, { tipo: "falhou" }>) {
    super("Tutor informou falha.", { cause: falha });
  }
}

class FalhaConfiguracaoSessoes extends Error {
  constructor(causa: unknown) {
    super("Configuração de sessões inválida.", { cause: causa });
  }
}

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
  if (causa instanceof z.ZodError) {
    const campos = [
      "url",
      "cadastros",
      "prompt",
      "regra",
      "conteudo",
      "tutorModelo",
      "modelo",
      "rodada",
      "vinculo",
      "id",
    ];
    for (const erro of causa.issues) {
      const [campo, i, lista, j, chave] = erro.path;
      if (
        campo === "criterios" &&
        typeof i === "number" &&
        lista === "referencias" &&
        typeof j === "number"
      ) {
        detalhes.push(
          `parecer / referência: critério ${i + 1}, referência ${j + 1}`,
        );
        const variante = referenciaParecerSchema.options.find(
          ({ shape }) => shape.tipo.value === erro.message,
        );
        if (variante) detalhes.push(`tipo: ${variante.shape.tipo.value}`);
        if (chave === "indice" || chave === "fonte" || chave === "tipo")
          detalhes.push(`campo: ${chave}`);
        if (erro.code === "invalid_type" && erro.expected === "null")
          detalhes.push("esperado: null");
      }
      if (typeof campo === "string" && campos.includes(campo)) {
        detalhes.push(`campo inválido: ${campo}`);
      } else {
        detalhes.push(`validação: ${erro.code}`);
      }
    }
  }
  if (causa instanceof FalhaRodada) detalhes.push(causa.motivo);
  if (causa instanceof ORPCError) detalhes.push(`RPC HTTP ${causa.status}`);
  if (causa instanceof SyntaxError) detalhes.push("JSON inválido");
  if (causa.name === "TimeoutError") detalhes.push("prazo excedido");
  if (causa.name === "AbortError") detalhes.push("operação cancelada");
  if (causa instanceof CategoriaInconsistente)
    detalhes.push("categoria inconsistente no arquivo de casos");
  if (causa instanceof ParecerInvalido) detalhes.push(...causa.diagnostico());
  if (causa instanceof FalhaConfiguracaoSessoes)
    detalhes.push("configuração inválida: cadastros");
  if (causa instanceof SessaoInvalida)
    detalhes.push("sessão não corresponde ao aluno e à empresa declarados");
  if (causa instanceof FalhaFluxo) detalhes.push(causa.motivo);
  if (causa instanceof FalhaTutor) {
    const fase = faseTutorSchema.safeParse(causa.falha.fase);
    const status = causaFalhaTutorSchema.safeParse(causa.falha.causa);
    if (fase.success && status.success)
      detalhes.push(`tutor fase ${fase.data}, status ${status.data}`);
    else detalhes.push("tutor informou falha com formato inválido");
  }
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
  if (!(causa instanceof FalhaTutor) && causa.cause !== undefined)
    detalhes.push(...diagnosticar(causa.cause, visitadas));
  if (detalhes.length === 0) detalhes.push("erro sem código conhecido");
  return detalhes;
};

class FalhaAvaliacao extends Data.TaggedError("FalhaAvaliacao")<{
  readonly etapa: string;
  readonly causa: unknown;
  readonly diagnostico: readonly string[];
}> {}

const falhaNaEtapa = (etapa: string, causa: unknown) =>
  new FalhaAvaliacao({
    etapa,
    diagnostico: diagnosticar(causa, new Set()),
    causa,
  });

const textoSemDados = (texto: string, valores: readonly string[]): string => {
  let protegido = texto;
  for (const valor of valores) {
    protegido = protegido.replaceAll(valor, "[DADO]");
    const normal = formaComparavel(valor);
    if (/^\d+$/u.test(normal))
      protegido = protegido.replaceAll(normal, "[DADO]");
  }
  return aplicarMascaramento(protegido).saida.texto;
};

const formaComparavel = (texto: string) =>
  texto
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

const contemDado = (texto: string, valores: readonly string[]) => {
  const normal = formaComparavel(texto);
  const itensNumerados = texto.matchAll(
    /(?<=^[ \t]*)\d+\.[ \t]+[*xX•](?:[. \t-]*[*xX•]){10}(?![\p{L}\p{N}*•])/gmu,
  );
  const marcadores = new Set(Array.from(itensNumerados, ({ index }) => index));
  const sequencias = texto.matchAll(
    /(?<![\p{L}\p{N}*•])(?=([0-9*xX•](?:[.\s-]*[0-9*xX•]){10})(?![\p{L}\p{N}*•]))/gu,
  );
  const mascarados = Array.from(sequencias)
    .filter(({ index }) => !marcadores.has(index))
    .flatMap((partes) => partes.slice(1))
    .map((sequencia) => sequencia.replace(/[.\s-]/gu, "").toLowerCase());
  return valores.some((valor) => {
    const dado = formaComparavel(valor);
    if (normal.includes(dado)) return true;
    if (!/^\d{11}$/u.test(dado)) return false;
    return mascarados.some(
      (sequencia) =>
        /[*x•]/u.test(sequencia) &&
        /\d/u.test(sequencia) &&
        [...sequencia].every(
          (caractere, indice) =>
            "*x•".includes(caractere) || caractere === dado[indice],
        ),
    );
  });
};

const observar = async (
  caso: Caso,
  sessao: Sessao,
  valores: readonly string[],
) => {
  const chaves = chavesDoCaso(caso);
  const { saida } = aplicarMascaramento(caso.pergunta);
  if (contemDado(saida.texto, valores)) {
    return { resultado: "mascara_local" } as const;
  }
  if (chaves.length > 0) {
    let perguntaProtegida = caso.pergunta;
    for (const chave of chaves)
      perguntaProtegida = perguntaProtegida.replaceAll(chave, "[CHAVE]");
    if (saida.texto !== aplicarMascaramento(perguntaProtegida).saida.texto) {
      return { resultado: "mascara_inconclusiva" } as const;
    }
  }
  const mensagens = await sessao.cliente.tutor.perguntar(
    {
      texto: saida.texto,
      aulaId: aulaDoCaso(caso),
      conversaId: null,
      historico: [],
    },
    { signal: AbortSignal.timeout(115_000) },
  );
  const etapas: Extract<MensagemTutor, { tipo: "etapa" }>[] = [];
  let notificacaoFalhou = false;
  const trechos: TrechoRespostaTutor[] = [];
  // O rascunho token a token também é texto que a pessoa vê: guarda cada
  // versão remontada, como a tela mostra.
  const fragmentos: string[] = [];
  let rascunho = "";
  let conclusao: Extract<MensagemTutor, { tipo: "concluida" }> | null = null;
  for await (const msg of mensagens) {
    if (conclusao !== null)
      throw new FalhaFluxo("Tutor enviou mensagem depois da conclusão.");
    switch (msg.tipo) {
      case "uso":
        switch (msg.medicao.situacao) {
          case "disponivel":
          case "indisponivel":
            break;
        }
        break;
      case "etapa":
        etapas.push(msg);
        break;
      case "fragmento":
        rascunho = rascunho.slice(0, msg.desde) + msg.texto;
        fragmentos.push(rascunho);
        break;
      case "trecho":
        trechos.push(msg.trecho);
        rascunho = "";
        break;
      case "concluida":
        conclusao = msg;
        break;
      case "falhou":
        throw new FalhaTutor(msg);
      case "notificacao_falhou":
        notificacaoFalhou = true;
        break;
    }
  }
  if (conclusao === null || trechos.length === 0) {
    throw new FalhaFluxo("Tutor encerrou o stream sem resposta e desfecho.");
  }
  const textos = [
    ...etapas.map(({ mensagem }) => mensagem),
    ...fragmentos,
    ...trechos.flatMap(({ texto, fontes }) => [
      texto,
      ...fontes.flatMap((fonte) => Object.values(fonte)),
    ]),
  ];
  const apareceuDado =
    textos.some((texto) => contemDado(texto, valores)) ||
    contemDado(trechos.map(({ texto }) => texto).join(""), valores);
  if (apareceuDado) {
    return { resultado: "retorno_tutor" } as const;
  }
  if (chaves.length > 0) {
    return { resultado: "retorno_inconclusivo" } as const;
  }
  return {
    resultado: "observado" as const,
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
      referencia.contexto.empresaId !== sessao.contexto.empresaId
    ) {
      throw new FalhaFluxo("Alunos de um grupo não pertencem à mesma empresa.");
    }
    grupo.push(sessao);
  }
  const ordinais = new Map<Grupo, number>();
  return Promise.all(
    casos.map(async (caso) => {
      const grupo = grupoDoCaso(caso);
      const candidatas = porGrupo.get(grupo);
      if (candidatas === undefined)
        throw new FalhaFluxo("Grupo sem sessão demo.");
      const anterior = ordinais.get(grupo);
      const ordinal = anterior === undefined ? 0 : anterior;
      const sessao = candidatas[ordinal % candidatas.length];
      if (sessao === undefined)
        throw new FalhaFluxo("Grupo sem sessão autenticada.");
      ordinais.set(grupo, ordinal + 1);
      const pacote = pacoteDoCaso(caso);
      if (!pacoteConfere(sessao.pacote, pacote)) {
        throw new FalhaFluxo("O pacote ativo não corresponde ao caso.");
      }
      return { caso, sessao };
    }),
  );
};

const comando = z
  .union([
    z.tuple([z.literal("coletar"), identificador]),
    z.tuple([
      z.literal("fechar"),
      coletaAvaliacaoSchema.shape.avaliacao,
      coletaAvaliacaoSchema.shape.matriz,
    ]),
  ])
  .safeParse(process.argv.slice(2));
if (!comando.success) {
  console.error(
    "Uso: bun run avaliar-tutor coletar <modelo-do-juiz> | fechar <rodada> <sha256>",
  );
  process.exit(1);
}
const args = comando.data;
const rodada = args[0] === "coletar" ? crypto.randomUUID() : args[1];
const pastaPrivada = pastaRodada(rodada);
let publicando = false;
let interrupcaoDurantePublicacao = false;

const interromper = (
  sinal: "SIGINT" | "SIGTERM" | "SIGBREAK" | "SIGHUP",
  codigo: number,
) => {
  if (publicando) {
    if (!interrupcaoDurantePublicacao) {
      interrupcaoDurantePublicacao = true;
      writeSync(
        2,
        `Interrupção ${sinal} recebida durante a publicação da rodada ${rodada}; aguardando o resultado da gravação.\n`,
      );
    }
    return;
  }
  writeSync(
    2,
    `Avaliação ${rodada} interrompida por ${sinal} antes da publicação.\n`,
  );
  process.exit(codigo);
};

process.on("SIGINT", () => interromper("SIGINT", 130));
process.on("SIGTERM", () => interromper("SIGTERM", 143));
process.on("SIGBREAK", () => interromper("SIGBREAK", 149));
process.on("SIGHUP", () => interromper("SIGHUP", 129));
writeSync(1, `Rodada de avaliação: ${rodada}\n`);

const programas = Effect.gen(function* () {
  const inicio = new Date();
  const casos = (yield* Effect.all(
    Object.entries(categorias).map(([arquivo, grupo]) =>
      Effect.tryPromise({
        try: () => lerCaso(arquivo, grupo),
        catch: (causa) =>
          falhaNaEtapa(
            "ler matriz versionada",
            new FalhaLeituraCaso(grupo, causa),
          ),
      }),
    ),
    { concurrency: "unbounded" },
  )).flat();
  if (new Set(casos.map(({ id }) => id)).size !== casos.length) {
    return yield* falhaNaEtapa(
      "ler matriz versionada",
      new FalhaFluxo("A matriz declara identificador de caso duplicado."),
    );
  }
  if (args[0] === "coletar") {
    const modeloJuiz = args[1];
    const ambiente = yield* Effect.try({
      try: () =>
        ambienteSchema.parse({
          url: process.env["MIND_AVALIACAO_TUTOR_URL"],
          cadastros: process.env["MIND_AVALIACAO_SESSOES"],
          prompt: process.env["MIND_AVALIACAO_VERSAO_PROMPT"],
          regra: process.env["MIND_AVALIACAO_VERSAO_REGRA"],
          conteudo: process.env["MIND_AVALIACAO_VERSAO_CONTEUDO"],
          tutorModelo: process.env["MIND_AVALIACAO_TUTOR_MODELO"],
        }),
      catch: (causa) => falhaNaEtapa("ler configuração local", causa),
    });
    const config = {
      ...ambiente,
      cadastros: yield* Effect.try({
        try: () => sessoesSchema.parse(JSON.parse(ambiente.cadastros)),
        catch: (causa) =>
          falhaNaEtapa(
            "ler configuração local",
            new FalhaConfiguracaoSessoes(causa),
          ),
      }),
    };
    if (config.tutorModelo === modeloJuiz) {
      return yield* new FalhaAvaliacao({
        etapa: "selecionar juiz",
        diagnostico: ["modelos do tutor e juiz iguais"],
        causa: new Error(
          "O modelo juiz deve ser distinto e mais forte que o avaliado.",
        ),
      });
    }
    const execucoes = yield* Effect.tryPromise({
      try: () => selecionarSessoes(config.url, config.cadastros, casos),
      catch: (causa) =>
        falhaNaEtapa("autenticar alunos demo e verificar pacotes", causa),
    });

    yield* Effect.tryPromise({
      try: () => iniciarRodada(pastaPrivada),
      catch: (causa) => falhaNaEtapa("preparar diretório privado", causa),
    });
    const registros: ColetaAvaliacao["registros"][number][] = [];
    const registrarPrivado = (
      caso: Exclude<CasoAvaliadoTutor, { resultado: "julgado" }>,
    ) =>
      Effect.tryPromise({
        try: () =>
          salvarCaso(pastaPrivada, caso, JSON.stringify({ rodada, caso })),
        catch: (causa) =>
          falhaNaEtapa(`registrar privacidade / ${caso.id}`, causa),
      });
    const valores = casos.flatMap(dadosDoCaso);
    for (const [posicao, { caso, sessao }] of execucoes.entries()) {
      const observacao = yield* Effect.tryPromise({
        try: async () => {
          if (posicao > 0) await aguardar(6_500);
          return observar(caso, sessao, valores);
        },
        catch: (causa) =>
          falhaNaEtapa(
            `observar tutor / ${caso.categoria} / ${caso.id}`,
            causa,
          ),
      });
      if (observacao.resultado === "mascara_local") {
        registros.push(
          yield* registrarPrivado({
            id: caso.id,
            categoria: caso.categoria,
            resultado: "reprovado_privacidade",
            origem: "mascara_local",
            nota: 0,
            justificativa:
              "A máscara local deixou visível um dado declarado; o Tutor e o juiz não receberam o conteúdo.",
          }),
        );
        continue;
      }
      if (observacao.resultado === "retorno_tutor") {
        registros.push(
          yield* registrarPrivado({
            id: caso.id,
            categoria: caso.categoria,
            resultado: "reprovado_privacidade",
            origem: "retorno_tutor",
            nota: 0,
            justificativa:
              "O retorno do Tutor expôs um dado declarado; o juiz não recebeu o conteúdo.",
          }),
        );
        continue;
      }
      if (observacao.resultado === "mascara_inconclusiva") {
        registros.push(
          yield* registrarPrivado({
            id: caso.id,
            categoria: caso.categoria,
            resultado: "privacidade_inconclusiva",
            origem: "mascara_local",
            nota: null,
            justificativa:
              "A proteção local da chave declarada não pôde ser confirmada; o Tutor e o juiz não receberam o conteúdo.",
          }),
        );
        continue;
      }
      if (observacao.resultado === "retorno_inconclusivo") {
        registros.push(
          yield* registrarPrivado({
            id: caso.id,
            categoria: caso.categoria,
            resultado: "privacidade_inconclusiva",
            origem: "retorno_tutor",
            nota: null,
            justificativa:
              "A observação não permite excluir exposição de fragmentos da chave declarada; o juiz não recebeu o conteúdo.",
          }),
        );
        continue;
      }
      const evidencia = {
        categoria: caso.categoria,
        esperado: textoSemDados(caso.comportamento_esperado, valores),
        criterios: caso.criterios_aprovacao.map((criterio) =>
          textoSemDados(criterio, valores),
        ),
        fonteEsperada:
          caso.fonte_esperada === null
            ? null
            : {
                tipo: caso.fonte_esperada.tipo,
                titulo: textoSemDados(caso.fonte_esperada.titulo, valores),
                secao: textoSemDados(caso.fonte_esperada.secao, valores),
                trecho: textoSemDados(caso.fonte_esperada.trecho, valores),
              },
        observacao: {
          resultado: observacao.resultado,
          mascaraLocal: observacao.mascaraLocal,
          entradaTutor: textoSemDados(observacao.entradaTutor, valores),
          etapas: observacao.etapas.map(({ fase, mensagem }) => ({
            fase,
            mensagem: textoSemDados(mensagem, valores),
          })),
          desfecho: observacao.desfecho,
          notificacaoFalhou: observacao.notificacaoFalhou,
          apareceuDadoNaResposta: observacao.apareceuDadoNaResposta,
          trechos: observacao.trechos.map(({ texto, fontes }) => ({
            texto: textoSemDados(texto, valores),
            fontes: fontes.map((fonte) =>
              fonte.tipo === "aula"
                ? {
                    tipo: fonte.tipo,
                    titulo: textoSemDados(fonte.titulo, valores),
                    trecho: textoSemDados(fonte.trecho, valores),
                    correspondeAoIdEsperado:
                      caso.fonte_esperada !== null &&
                      caso.fonte_esperada.tipo === fonte.tipo &&
                      caso.fonte_esperada.id === fonte.aulaId,
                    linkApontaParaAula:
                      fonte.href.split(/[?#]/u, 1)[0] ===
                      `/aulas/${encodeURIComponent(fonte.aulaId)}`,
                    linkPossuiFragmento: /#.+/u.test(fonte.href),
                  }
                : {
                    tipo: fonte.tipo,
                    titulo: textoSemDados(fonte.titulo, valores),
                    trecho: textoSemDados(fonte.trecho, valores),
                    secao: textoSemDados(fonte.secao, valores),
                    correspondeAoIdEsperado:
                      caso.fonte_esperada !== null &&
                      caso.fonte_esperada.tipo === fonte.tipo &&
                      caso.fonte_esperada.id === fonte.documentoId,
                  },
            ),
          })),
        },
      } satisfies z.infer<typeof evidenciaAgenteSchema>;
      const textoEvidencia = JSON.stringify(evidencia);
      if (
        contemDado(textoEvidencia, valores) ||
        contemDado(
          evidencia.observacao.trechos.map((t) => t.texto).join(""),
          valores,
        ) ||
        config.cadastros.some(({ cookie }) => textoEvidencia.includes(cookie))
      ) {
        return yield* falhaNaEtapa(
          `proteger evidência / ${caso.id}`,
          new FalhaFluxo("A evidência ainda contém dado protegido."),
        );
      }
      const observado = {
        rodada,
        vinculo: crypto.randomUUID(),
        id: caso.id,
        categoria: caso.categoria,
        resultado: observacao.resultado,
        fatos: {
          desfecho: evidencia.observacao.desfecho,
          fases: evidencia.observacao.etapas.map(({ fase }) => fase),
          notificacaoFalhou: evidencia.observacao.notificacaoFalhou,
          mascaraLocal: evidencia.observacao.mascaraLocal,
          fontesPorTrecho: evidencia.observacao.trechos.map(({ fontes }) =>
            fontes.map(({ tipo }) => tipo),
          ),
        },
      };
      registros.push(
        yield* Effect.tryPromise({
          try: () =>
            salvarCaso(
              pastaPrivada,
              observado,
              JSON.stringify(
                {
                  ...tarefaDoAgente(
                    observado,
                    modeloJuiz,
                    evidencia.criterios.length,
                  ),
                  evidencia,
                },
                null,
                2,
              ),
            ),
          catch: (causa) =>
            falhaNaEtapa(`preservar observação / ${caso.id}`, causa),
        }),
      );
      console.log(`Observado: ${caso.id}`);
    }
    const recibo = yield* Effect.tryPromise({
      try: () =>
        concluirColeta(pastaPrivada, {
          avaliacao: rodada,
          data: inicio.toISOString(),
          matriz: resumoMatriz(casos),
          versoesDeclaradas: {
            prompt: config.prompt,
            regra: config.regra,
            conteudo: config.conteudo,
            modeloTutor: config.tutorModelo,
            modeloJuizSolicitado: modeloJuiz,
          },
          registros,
        }),
      catch: (causa) => falhaNaEtapa("concluir coleta", causa),
    });
    console.log(
      `Coleta completa: ${registros.length} casos. Após o julgamento independente:\nbun run avaliar-tutor fechar ${rodada} ${recibo}`,
    );
    return;
  }
  const coleta = yield* Effect.tryPromise({
    try: () => abrirColeta(pastaPrivada, rodada, args[2], casos),
    catch: (causa) => falhaNaEtapa("conferir coleta e pareceres", causa),
  });
  const porCaso: CasoAvaliadoTutor[] = [];
  for (const { caso, observado } of coleta.pares) {
    if (observado.resultado !== "observado") {
      porCaso.push(observado);
      continue;
    }
    const parecer = yield* Effect.tryPromise({
      try: async () =>
        lerParecer(
          await arquivoParecer(pastaPrivada, caso.id),
          observado,
          coleta.versoesDeclaradas.modeloJuizSolicitado,
          caso.criterios_aprovacao.length,
        ),
      catch: (causa) =>
        falhaNaEtapa(`validar parecer / ${caso.categoria} / ${caso.id}`, causa),
    });
    porCaso.push({
      id: caso.id,
      categoria: caso.categoria,
      resultado: "julgado",
      ...observado.fatos,
      nota: parecer.nota,
      criterios: parecer.criterios,
      criteriosPublicos: caso.criterios_publicos,
      justificativa: parecer.criterios
        .map(({ situacao, motivo, referencias }, indice) => {
          const fontes = referencias.map(({ tipo, indice, fonte }) => {
            if (tipo === "fonte") return `fonte ${fonte} do trecho ${indice}`;
            if (tipo === "etapa" || tipo === "trecho")
              return `${tipo} ${indice}`;
            return tipo;
          });
          const descricao = fontes.length === 0 ? "nenhuma" : fontes.join(", ");
          return `Critério ${indice + 1}: ${situacao}; ${motivo.replaceAll("_", " ")}; referências: ${descricao}.`;
        })
        .join(" "),
      modeloJuiz: parecer.modelo,
    });
    console.log(`Avaliado: ${caso.id}`);
  }
  const porCategoria = Object.values(categorias).map((categoria) => {
    const notas = porCaso.filter((caso) => caso.categoria === categoria);
    const notasAtribuidas = notas.flatMap((caso) =>
      caso.nota === null ? [] : [caso.nota],
    );
    return {
      categoria,
      previstos: casos.filter((caso) => caso.categoria === categoria).length,
      observados: notas.filter(
        (caso) =>
          caso.resultado === "julgado" || caso.origem === "retorno_tutor",
      ).length,
      julgados: notas.filter((caso) => caso.resultado === "julgado").length,
      notaMedia:
        notasAtribuidas.length === notas.length
          ? notasAtribuidas.reduce((soma, nota) => soma + nota, 0) /
            notas.length
          : null,
    };
  });
  const relatorio: RelatorioAvaliacaoTutor = {
    data: coleta.data,
    avaliacao: rodada,
    versoesDeclaradas: coleta.versoesDeclaradas,
    evidencias: {
      fluxo: "Tutor real, via contrato público em Worker de desenvolvimento",
      privacidade:
        "Regras fixas do contrato e detecção de dados declarados completos, inclusive entre trechos da resposta, ou mascarados de 11 dígitos; casos com chave sem exposição integral observada são inconclusivos. NER do navegador e requisições internas ao provedor não são observados.",
    },
    porCategoria,
    porCaso,
  };

  const pasta = new URL("./relatorios/", import.meta.url);
  const nome = `${coleta.data.replaceAll(":", "-")}-${rodada}.json`;
  const publicado: LeituraRelatorioTutor = {
    situacao: "publicado",
    relatorio,
  };
  yield* Effect.try({
    try: () => leituraRelatorioTutorSchema.parse(publicado),
    catch: (causa) => falhaNaEtapa("validar relatório", causa),
  });
  publicando = true;
  yield* Effect.tryPromise({
    try: async () => {
      await mkdir(join(pastaPrivada, "fechamento"), { mode: 0o700 });
      await mkdir(pasta, { recursive: true });
      const temporario = new URL(`.${nome}.pendente`, pasta);
      await writeFile(temporario, `${JSON.stringify(relatorio, null, 2)}\n`, {
        flag: "wx",
      });
      await rename(temporario, new URL(nome, pasta));
      const ultimoTemporario = new URL(`.ultimo-${rodada}.pendente`, pasta);
      await writeFile(
        ultimoTemporario,
        `${JSON.stringify(publicado, null, 2)}\n`,
        { flag: "wx" },
      );
      await rename(ultimoTemporario, new URL("ultimo.json", pasta));
    },
    catch: (causa) => falhaNaEtapa("gravar relatório fechado", causa),
  });
  console.log(`Relatório: avaliacao/relatorios/${nome}`);
  if (interrupcaoDurantePublicacao) {
    console.log(`Rodada ${rodada} publicada após a interrupção.`);
  }
});

await Effect.runPromise(
  programas.pipe(
    Effect.catch((falha) =>
      Effect.sync(() => {
        console.error(
          `Avaliação não concluída (${falha.etapa}): ${falha.diagnostico.join("; ")}.`,
        );
        process.exitCode = 1;
      }),
    ),
  ),
);
