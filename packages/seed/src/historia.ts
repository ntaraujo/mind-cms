import { carregarAcervoDemonstracao } from "./acervo";
import { mapearAcervoParaPublicacao } from "./acervo-publicacao";
import { montarAgendaLumen, selecionarTurmaDemonstracao } from "./agenda";
import { montarBemEstarDemonstracao } from "./bem-estar";
import { empresasDemonstracao } from "./empresas";
import { carregarParticipantesDemonstracao } from "./participantes";
import { montarPerfisDaCarga } from "./perfil-inicial";
import {
  montarProgressoDemonstracao,
  montarReflexoesIndividuais,
} from "./progresso";
import { questionarioDemonstracao } from "./questionario";
import { montarRegrasRecomendacao } from "./recomendacao";
import { historicoIndividualDemonstracaoSchema } from "@mind/contrato";
import { Data, Effect } from "effect";
import type { montarAulasGravacaoDemonstracao } from "./aula-gravacao";
import { montarMarcosPublicacaoDemonstracao } from "./plano-progresso";

/** Falha ao ler ou decodificar o histórico individual da demonstração. */
export class FalhaLeituraHistoricoIndividual extends Data.TaggedError(
  "FalhaLeituraHistoricoIndividual",
)<{
  readonly etapa: "leitura" | "decodificacao";
  readonly causa: unknown;
}> {}

const lerHistoricoIndividual = () =>
  Effect.tryPromise({
    try: () =>
      Bun.file(
        new URL(
          "../conteudo/demonstracao/historico-individual.json",
          import.meta.url,
        ),
      ).text(),
    catch: (causa) =>
      new FalhaLeituraHistoricoIndividual({ etapa: "leitura", causa }),
  }).pipe(
    Effect.flatMap((texto) =>
      Effect.try({
        try: () =>
          historicoIndividualDemonstracaoSchema.parse(JSON.parse(texto)),
        catch: (causa) =>
          new FalhaLeituraHistoricoIndividual({
            etapa: "decodificacao",
            causa,
          }),
      }),
    ),
  );

export const montarHistoriaDemonstracao = (
  referencia: Date,
  meios: {
    gravacao: Parameters<typeof montarAulasGravacaoDemonstracao>[1];
    linkPassado: string;
    linkFuturo: string;
  },
) =>
  Effect.gen(function* () {
    const acervo = yield* carregarAcervoDemonstracao();
    const participantesDemonstracao =
      yield* carregarParticipantesDemonstracao();
    const turmaDemonstracao = selecionarTurmaDemonstracao(
      participantesDemonstracao,
    );
    const agenda = montarAgendaLumen(
      referencia,
      {
        gravacaoId: meios.gravacao.arquivoId,
        linkPassado: meios.linkPassado,
        linkFuturo: meios.linkFuturo,
      },
      turmaDemonstracao,
    );
    const publicacao = yield* mapearAcervoParaPublicacao(
      acervo,
      agenda,
      meios.gravacao,
    );
    const marcosPublicacao = montarMarcosPublicacaoDemonstracao(
      referencia,
      agenda,
    );
    const historicoIndividual = yield* lerHistoricoIndividual();
    return {
      acervo,
      publicacao,
      marcosPublicacao,
      empresas: empresasDemonstracao,
      participantes: participantesDemonstracao,
      perfisIniciais: yield* montarPerfisDaCarga(
        participantesDemonstracao,
        referencia,
      ),
      progresso: yield* montarProgressoDemonstracao(
        referencia,
        publicacao,
        agenda,
        participantesDemonstracao,
        turmaDemonstracao,
        historicoIndividual,
        marcosPublicacao,
      ),
      reflexoesIndividuais: {
        empresaId: historicoIndividual.empresaId,
        usuarioId: historicoIndividual.usuarioId,
        itens: yield* montarReflexoesIndividuais(
          referencia,
          publicacao,
          historicoIndividual,
        ),
      },
      questionario: questionarioDemonstracao,
      bemEstar: montarBemEstarDemonstracao(
        referencia,
        questionarioDemonstracao,
        turmaDemonstracao,
      ),
      agenda,
      regras: yield* montarRegrasRecomendacao(),
    };
  });

export type HistoriaDemonstracao = Effect.Success<
  ReturnType<typeof montarHistoriaDemonstracao>
>;
