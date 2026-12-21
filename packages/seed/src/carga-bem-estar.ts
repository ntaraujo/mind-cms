import {
  gravarCheckinDaCarga,
  type VerificarConsentimentoCheckin,
} from "../../servidor/modulos/bem-estar/servico";
import { gravarConsentimento } from "../../servidor/modulos/privacidade/consentimentos";
import { criarClienteConsentimentoCheckin } from "../../servidor/modulos/privacidade/rotas-transacionais";

import type { montarBemEstarDemonstracao } from "./bem-estar";

const verificarConsentimento: VerificarConsentimentoCheckin = (
  transacao,
  consentimentoId,
) => criarClienteConsentimentoCheckin(transacao)(consentimentoId);

export const prepararConsentimentoDaCarga = (
  transacao: Parameters<typeof gravarConsentimento>[0],
  dados: ReturnType<typeof montarBemEstarDemonstracao>[number],
) =>
  gravarConsentimento(
    transacao,
    dados.entradaConsentimento,
    dados.idConsentimento,
    dados.dataConsentimento,
  );

export const prepararCheckinDaCarga = (
  transacao: Parameters<typeof gravarCheckinDaCarga>[0],
  checkin: ReturnType<
    typeof montarBemEstarDemonstracao
  >[number]["checkins"][number],
) =>
  gravarCheckinDaCarga(
    transacao,
    checkin.registro,
    checkin.jornadaId,
    checkin.resposta,
    verificarConsentimento,
  );
