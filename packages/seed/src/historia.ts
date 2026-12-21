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
import type { montarAulaGravacaoDemonstracao } from "./aula-gravacao";
import { montarMarcosPublicacaoDemonstracao } from "./plano-progresso";

export const montarHistoriaDemonstracao = async (
  referencia: Date,
  meios: {
    gravacao: Parameters<typeof montarAulaGravacaoDemonstracao>[1];
    linkPassado: string;
    linkFuturo: string;
  },
) => {
  const acervo = await carregarAcervoDemonstracao();
  const participantesDemonstracao = await carregarParticipantesDemonstracao();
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
  const publicacao = mapearAcervoParaPublicacao(acervo, agenda, meios.gravacao);
  const marcosPublicacao = montarMarcosPublicacaoDemonstracao(
    referencia,
    agenda,
  );
  const historicoIndividual = historicoIndividualDemonstracaoSchema.parse(
    JSON.parse(
      await Bun.file(
        new URL(
          "../conteudo/demonstracao/historico-individual.json",
          import.meta.url,
        ),
      ).text(),
    ),
  );
  return {
    acervo,
    publicacao,
    marcosPublicacao,
    empresas: empresasDemonstracao,
    participantes: participantesDemonstracao,
    perfisIniciais: montarPerfisDaCarga(participantesDemonstracao, referencia),
    progresso: montarProgressoDemonstracao(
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
      itens: montarReflexoesIndividuais(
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
    regras: await montarRegrasRecomendacao(),
  };
};
