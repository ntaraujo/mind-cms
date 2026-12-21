import type { ContextoAutenticado } from "@mind/contrato";
import { Cause, Data, Effect, Exit, Redacted } from "effect";

import { prepararEscopoConteudo } from "../../servidor/modulos/conteudo/leitura";
import { habilitarAcessoPlataforma } from "../../servidor/modulos/empresas/operacoes";
import { gravarPerfilDaCarga } from "../../servidor/modulos/recomendacao/carga";
import type { BancoComContexto } from "../../servidor/src/banco/servico";
import type { criarCapacidadeCarga } from "./capacidade-carga";
import {
  gravarAcervoDemonstracao,
  gravarPublicacaoGravacaoDemonstracao,
  gravarPublicacaoPosteriorDemonstracao,
} from "./carga-acervo";
import { carregarAgendaDemonstracao } from "./carga-agenda";
import {
  prepararCheckinDaCarga,
  prepararConsentimentoDaCarga,
} from "./carga-bem-estar";
import { carregarEmpresaDemonstracao } from "./carga-empresa";
import { carregarMetricasDemonstracao } from "./carga-metricas";
import {
  gravarProgressoDemonstracao,
  gravarReflexoesIndividuais,
} from "./carga-progresso";
import { projetarCertificadosDemonstracao } from "./certificados";
import {
  carregarMidiaDemonstracao,
  montarMidiasDemonstracao,
} from "./carga-midia";
import { prepararFontesTutor } from "./fontes-tutor";
import { montarHistoriaDemonstracao } from "./historia";

type ResultadoFontesTutor = Effect.Success<
  ReturnType<typeof prepararFontesTutor>
>;

export class FalhaPreparacaoFontesTutor extends Data.TaggedError(
  "FalhaPreparacaoFontesTutor",
)<{
  readonly falhas: Redacted.Redacted<
    ReadonlyArray<
      Extract<
        | ResultadoFontesTutor["resultadosAulas"][number]
        | ResultadoFontesTutor["resultadosDocumentos"][number],
        { estado: "falha" | "parcial" }
      >
    >
  >;
}> {}

export const carregarHistoriaDemonstracao = (
  banco: BancoComContexto,
  capacidadeCarga: ReturnType<typeof criarCapacidadeCarga>,
  contexto: ContextoAutenticado,
  armazenamento: Parameters<typeof carregarMidiaDemonstracao>[1],
  referencia: Date,
  meios: Parameters<typeof montarHistoriaDemonstracao>[1],
  nomesArquivos: Parameters<typeof montarMidiasDemonstracao>[2],
  gravacaoDemonstracao: Parameters<typeof montarMidiasDemonstracao>[3],
  lerNomeCertificado: (
    alvo: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
  ) => Effect.Effect<string, Error>,
) =>
  Effect.gen(function* () {
    const historia = yield* Effect.tryPromise(() =>
      montarHistoriaDemonstracao(referencia, meios),
    );
    const { agenda, publicacao, questionario } = historia;
    const arquivos = yield* Effect.try(() =>
      montarMidiasDemonstracao(
        publicacao,
        referencia,
        nomesArquivos,
        gravacaoDemonstracao,
      ),
    );
    const legendas = yield* carregarMidiaDemonstracao(
      banco,
      armazenamento,
      contexto,
      arquivos,
    );
    const plataforma = contexto.usuarioId;
    for (const empresa of historia.empresas) {
      const empresaId = empresa.id;
      yield* banco.executar({ empresaId, usuarioId: plataforma }, (tx) =>
        Effect.gen(function* () {
          yield* habilitarAcessoPlataforma(tx);
          yield* carregarEmpresaDemonstracao(tx, empresa, historia.regras);
        }),
      );
      yield* capacidadeCarga.gravarQuestionario(
        { empresaId, usuarioId: plataforma },
        questionario,
      );
    }
    const contextoAgenda = {
      empresaId: agenda.empresaId,
      usuarioId: plataforma,
    };
    yield* banco.executar(contextoAgenda, (tx) =>
      Effect.gen(function* () {
        yield* prepararEscopoConteudo(tx, true, { cursos: [], jornadas: [] });
        yield* gravarAcervoDemonstracao(tx, publicacao);
      }),
    );
    yield* banco.executar(contextoAgenda, (tx) =>
      carregarAgendaDemonstracao(tx, agenda.empresaId, agenda),
    );
    for (const {
      empresaId,
      usuarioId,
      perfil,
      respondidoEm,
    } of historia.perfisIniciais)
      yield* banco.executar({ empresaId, usuarioId }, (tx) =>
        gravarPerfilDaCarga(tx, empresaId, usuarioId, perfil, respondidoEm),
      );
    for (const progresso of historia.progresso) {
      const { empresaId, usuarioId } = progresso;
      const certificados =
        progresso.matricula.concluidaEm === null
          ? []
          : yield* Effect.gen(function* () {
              const nome = yield* lerNomeCertificado({ empresaId, usuarioId });
              return yield* Effect.try(() =>
                projetarCertificadosDemonstracao(historia, progresso, nome),
              );
            });
      yield* banco.executar({ empresaId, usuarioId }, (tx) =>
        gravarProgressoDemonstracao(tx, progresso, certificados),
      );
    }
    const { empresaId, usuarioId, itens } = historia.reflexoesIndividuais;
    yield* banco.executar({ empresaId, usuarioId }, (tx) =>
      gravarReflexoesIndividuais(tx, itens),
    );
    yield* banco.executar(contextoAgenda, (tx) =>
      Effect.gen(function* () {
        yield* prepararEscopoConteudo(tx, true, { cursos: [], jornadas: [] });
        yield* gravarPublicacaoGravacaoDemonstracao(tx, publicacao);
        yield* gravarPublicacaoPosteriorDemonstracao(tx, publicacao);
      }),
    );
    for (const dados of historia.bemEstar) {
      const { empresaId, usuarioId } = dados;
      yield* banco.executar({ empresaId, usuarioId }, (tx) =>
        Effect.gen(function* () {
          yield* prepararConsentimentoDaCarga(tx, dados);
          for (const checkin of dados.checkins)
            yield* prepararCheckinDaCarga(tx, checkin);
        }),
      );
    }
    for (const { id: empresaId } of historia.empresas)
      yield* banco.executar({ empresaId, usuarioId: plataforma }, (tx) =>
        carregarMetricasDemonstracao(tx, historia, empresaId),
      );
    const fontes = yield* prepararFontesTutor(publicacao.fontesTutor, legendas);
    const aulas = fontes.resultadosAulas
      .filter((resultado) => resultado.estado !== "falha")
      .map((resultado) => resultado.fonte);
    const documentos = fontes.resultadosDocumentos
      .filter((resultado) => resultado.estado === "preparada")
      .map((resultado) => resultado.fonte);
    const falhas = [
      ...fontes.resultadosAulas.filter(
        (resultado) => resultado.estado !== "preparada",
      ),
      ...fontes.resultadosDocumentos.filter(
        (resultado) => resultado.estado === "falha",
      ),
    ];
    const gravacao = yield* Effect.exit(
      capacidadeCarga.gravarIndiceTutor(contextoAgenda, { aulas, documentos }),
    );
    if (falhas.length > 0)
      return yield* Effect.failCause(
        Cause.combine(
          Cause.fail(
            new FalhaPreparacaoFontesTutor({ falhas: Redacted.make(falhas) }),
          ),
          Exit.isFailure(gravacao) ? gravacao.cause : Cause.empty,
        ),
      );
    if (Exit.isFailure(gravacao))
      return yield* Effect.failCause(gravacao.cause);
  });
