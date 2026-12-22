import {
  midiasDemonstracaoSchema,
  senhaMaxima,
  senhaMinima,
} from "@mind/contrato";
import { Cause, Console, Data, Effect, Redacted } from "effect";
import {
  carregarIdentidadesLocais,
  comSessaoPlataformaLocal,
} from "../../servidor/modulos/identidade/carga-local";
import {
  criarComposicaoCargaMidiaLocal,
  prepararArmazenamentoMidiaLocal,
} from "../../servidor/src/index";
import {
  criarEmbeddingsCarga,
  FalhaHttpEmbeddingsCarga,
} from "../../servidor/modulos/tutor/embeddings-carga";
import {
  EmbeddingsTutor,
  FalhaCargaTutor,
} from "../../servidor/modulos/tutor/indexador";
import { FalhaModeloTutor } from "../../servidor/modulos/tutor/modelos";
import { criarServicoBanco } from "../../servidor/src/banco/servico";
import { impedirCoordenacaoCarga } from "../../servidor/src/agendamentos/coordenacao";
import {
  ErroPublicacao,
  criarReceptorDesfechos,
  type PublicadorEventos,
} from "../../servidor/src/eventos/publicador";
import { LinkSessaoDemonstracaoAusente } from "./carga-agenda";
import { RegrasDaEmpresaAusentes } from "./carga-empresa";
import {
  carregarHistoriaDemonstracao,
  FalhaPreparacaoFontesTutor,
} from "./carga-historia";
import { ReferenciaAgendaAusente } from "./carga-metricas";
import { ReferenciaMidiaInvalida } from "./carga-midia";
import { criarCapacidadeCarga } from "./capacidade-carga";

/** Variável de ambiente exigida pela carga não foi definida. */
export class VariavelCargaAusente extends Data.TaggedError(
  "VariavelCargaAusente",
)<{ readonly nome: string }> {
  override readonly message = `Defina ${this.nome}`;
}

/** Variável de ambiente definida, mas fora do formato que a carga exige. */
export class VariavelCargaInvalida extends Data.TaggedError(
  "VariavelCargaInvalida",
)<{
  readonly nome: string;
  readonly motivo:
    | "MIND_DEMO_REFERENCIA exige data ISO com fuso"
    | "MIND_DEMO_REFERENCIA contém data inválida"
    | "BETTER_AUTH_SECRET exige 32 caracteres ou mais"
    | `Tamanho inválido em ${string}`;
}> {
  override readonly message = this.motivo;
}

/** Variável de ambiente presente, mas ilegível; a causa segue protegida. */
export class ConfiguracaoCargaInvalida extends Data.TaggedError(
  "ConfiguracaoCargaInvalida",
)<{
  readonly mensagem:
    | "MIND_APP_ORIGEM inválida"
    | "MIND_DEMO_MIDIAS inválido"
    | "DATABASE_URL_APP inválida";
  readonly causa: Redacted.Redacted<unknown>;
}> {
  override readonly message = this.mensagem;
}

export const obrigatoria = (nome: string) =>
  Effect.suspend(() => {
    const valor = process.env[nome];
    return valor === undefined || valor.trim() === ""
      ? Effect.fail(new VariavelCargaAusente({ nome }))
      : Effect.succeed(valor);
  });

const senha = (nome: string) =>
  obrigatoria(nome).pipe(
    Effect.flatMap((valor) =>
      valor.length < senhaMinima || valor.length > senhaMaxima
        ? Effect.fail(
            new VariavelCargaInvalida({
              nome,
              motivo: `Tamanho inválido em ${nome}`,
            }),
          )
        : Effect.succeed(valor),
    ),
  );

export const lerMidiasDemonstracao = () =>
  Effect.gen(function* () {
    const midiasInformadas = yield* obrigatoria("MIND_DEMO_MIDIAS");
    return yield* Effect.try({
      try: () => midiasDemonstracaoSchema.parse(JSON.parse(midiasInformadas)),
      catch: (causa) =>
        new ConfiguracaoCargaInvalida({
          mensagem: "MIND_DEMO_MIDIAS inválido",
          causa: Redacted.make(causa),
        }),
    });
  });

/** Lê e confere no ambiente tudo o que a carga usa, antes de tocar no banco. */
export const lerConfiguracaoCarga = () =>
  Effect.gen(function* () {
    const referenciaInformada = yield* obrigatoria("MIND_DEMO_REFERENCIA");
    const partesReferencia =
      /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(
        referenciaInformada,
      );
    if (partesReferencia === null)
      return yield* Effect.fail(
        new VariavelCargaInvalida({
          nome: "MIND_DEMO_REFERENCIA",
          motivo: "MIND_DEMO_REFERENCIA exige data ISO com fuso",
        }),
      );
    const anoReferencia = Number(partesReferencia[1]);
    const mesReferencia = Number(partesReferencia[2]);
    const diaReferencia = Number(partesReferencia[3]);
    const fimDoMes = new Date(0);
    fimDoMes.setUTCFullYear(anoReferencia, mesReferencia, 0);
    const referencia = new Date(referenciaInformada);
    if (
      diaReferencia > fimDoMes.getUTCDate() ||
      Number.isNaN(referencia.getTime())
    )
      return yield* Effect.fail(
        new VariavelCargaInvalida({
          nome: "MIND_DEMO_REFERENCIA",
          motivo: "MIND_DEMO_REFERENCIA contém data inválida",
        }),
      );

    const origemInformada = yield* obrigatoria("MIND_APP_ORIGEM");
    const origem = yield* Effect.try({
      try: () => new URL(origemInformada).origin,
      catch: (causa) =>
        new ConfiguracaoCargaInvalida({
          mensagem: "MIND_APP_ORIGEM inválida",
          causa: Redacted.make(causa),
        }),
    });
    const segredo = yield* obrigatoria("BETTER_AUTH_SECRET");
    if (segredo.length < 32)
      return yield* Effect.fail(
        new VariavelCargaInvalida({
          nome: "BETTER_AUTH_SECRET",
          motivo: "BETTER_AUTH_SECRET exige 32 caracteres ou mais",
        }),
      );
    const senhas = {
      aluno: yield* senha("MIND_DEMO_SENHA_ALUNO"),
      admin: yield* senha("MIND_DEMO_SENHA_ADMIN"),
      plataforma: yield* senha("MIND_DEMO_SENHA_PLATAFORMA"),
    };
    const midias = yield* lerMidiasDemonstracao();
    const credenciais = yield* obrigatoria("MIDIA_UPLOAD");
    const armazenamento = yield* prepararArmazenamentoMidiaLocal(credenciais);
    const embeddings = criarEmbeddingsCarga(
      yield* obrigatoria("MIND_CARGA_IA_CONTA"),
      Redacted.make(yield* obrigatoria("MIND_CARGA_IA_CHAVE")),
    );
    return {
      referencia,
      origem,
      segredo,
      senhas,
      midias,
      armazenamento,
      embeddings,
    };
  });

export type ConfiguracaoCarga = Effect.Success<
  ReturnType<typeof lerConfiguracaoCarga>
>;

/**
 * Carrega a história de demonstração no banco indicado, pelas mesmas rotas
 * do sistema. O banco precisa estar vazio, com as migrations aplicadas.
 */
export const carregarDemonstracao = (
  configuracao: ConfiguracaoCarga,
  alvo: {
    readonly url: string;
    readonly urlCarga: string;
    readonly nome: string;
  },
) =>
  Effect.gen(function* () {
    const {
      referencia,
      origem,
      segredo,
      senhas,
      midias,
      armazenamento,
      embeddings,
    } = configuracao;
    const { url, urlCarga } = alvo;
    const publicador: PublicadorEventos = {
      publicarTopico: (tipo) =>
        Effect.fail(
          new ErroPublicacao({
            tipo,
            causa: new Error("Publicação proibida na carga direta"),
          }),
        ),
    };

    let etapa = "identidades locais";
    const carga = Effect.gen(function* () {
      const receptor = criarReceptorDesfechos();
      const lerNomeCertificado = yield* carregarIdentidadesLocais(
        url,
        senhas,
        referencia,
      );
      etapa = "entrada da plataforma";
      yield* comSessaoPlataformaLocal(
        url,
        origem,
        segredo,
        senhas.plataforma,
        (plataforma) =>
          Effect.gen(function* () {
            etapa = "conexão com banco";
            const banco = yield* criarServicoBanco(
              url,
              publicador,
              receptor.receber,
              impedirCoordenacaoCarga,
            );
            const bancoCarga = yield* criarServicoBanco(
              urlCarga,
              publicador,
              receptor.receber,
              impedirCoordenacaoCarga,
            );
            etapa = "história de demonstração";
            yield* carregarHistoriaDemonstracao(
              banco,
              criarCapacidadeCarga(bancoCarga),
              plataforma,
              criarComposicaoCargaMidiaLocal(banco, armazenamento, plataforma),
              referencia,
              midias,
              midias.arquivos,
              midias.gravacao,
              lerNomeCertificado,
            );
            etapa = "desfechos da publicação";
            for (const falha of receptor.falhas())
              return yield* Effect.fail(falha);
          }),
      );
    }).pipe(Effect.provideService(EmbeddingsTutor, embeddings), Effect.scoped);

    const resultado = yield* Effect.exit(carga);
    if (resultado._tag === "Failure") {
      yield* Effect.sync(() => {
        for (const razao of resultado.cause.reasons) {
          if (!Cause.isFailReason(razao)) {
            console.error(
              `Falha na carga de ${alvo.nome}; última etapa: ${etapa}; razão: ${Cause.isDieReason(razao) ? "Defeito" : "Interrupção"}`,
            );
            continue;
          }
          const falha = razao.error;
          const categoria =
            "_tag" in falha
              ? falha._tag
              : "estado" in falha
                ? "DesfechoPublicacao"
                : "ORPCError";
          const status =
            falha instanceof FalhaModeloTutor &&
            falha.causa instanceof FalhaHttpEmbeddingsCarga
              ? `; Workers AI HTTP ${falha.causa.status}`
              : "";
          const referenciaMidia =
            falha instanceof ReferenciaMidiaInvalida ? falha : null;
          const detalheMidia =
            referenciaMidia === null
              ? ""
              : referenciaMidia.referencia.tipo === "gravacao"
                ? `; mídia gravacao.${referenciaMidia.referencia.campo}: ${referenciaMidia.motivo}`
                : `; mídia publicacao.versoesAula[${referenciaMidia.referencia.versao}].dados.blocos[${referenciaMidia.referencia.bloco}].${referenciaMidia.referencia.campo}: ${referenciaMidia.motivo}`;
          const detalheFontes =
            falha instanceof FalhaPreparacaoFontesTutor
              ? (() => {
                  const falhas = Redacted.value(falha.falhas);
                  const totais = falhas.filter(
                    (item) => item.estado === "falha",
                  );
                  const parciais = falhas.filter(
                    (item) => item.estado === "parcial",
                  );
                  const transcricoes = parciais.flatMap((item) =>
                    Redacted.value(item.falhas),
                  );
                  const leitura = transcricoes.filter(
                    (item) => item.etapa === "leitura",
                  ).length;
                  const interpretacao = transcricoes.filter(
                    (item) => item.etapa === "interpretacao",
                  ).length;
                  const cargaFontes = totais.filter(
                    (item) => item.falha instanceof FalhaCargaTutor,
                  ).length;
                  const modelos = totais.filter(
                    (item) => item.falha instanceof FalhaModeloTutor,
                  ).length;
                  return `; provisionamento do tutor incompleto; publicações com falha total: ${totais.length}; aulas parciais: ${parciais.length}; falhas de transcrição: ${transcricoes.length} (leitura: ${leitura}, interpretação: ${interpretacao}); falhas totais na carga de fontes: ${cargaFontes}; falhas totais no modelo: ${modelos}`;
                })()
              : "";
          const detalheOperacional =
            falha instanceof LinkSessaoDemonstracaoAusente
              ? "; agenda.sessoes: link ausente"
              : falha instanceof RegrasDaEmpresaAusentes
                ? "; empresas: regras ausentes"
                : falha instanceof ReferenciaAgendaAusente
                  ? `; agenda.${falha.tipo === "evento" ? "inscricoes[].eventoId" : "presencas[].presenca.sessaoId"}: referência ausente`
                  : falha instanceof FalhaModeloTutor
                    ? `; operação do modelo: ${falha.operacao}`
                    : "estado" in falha && "tipo" in falha
                      ? `; publicação: ${falha.tipo}; estado: ${falha.estado}`
                      : "";
          console.error(
            `Falha na carga de ${alvo.nome}; última etapa: ${etapa}; categoria: ${categoria}${status}${detalheMidia}${detalheOperacional}${detalheFontes}`,
          );
        }
        process.exitCode = 1;
      });
    } else {
      yield* Console.log(`Demonstração carregada em ${alvo.nome}.`);
    }
  });
