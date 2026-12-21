import type { ConsentimentoId } from "@mind/contrato";

import type { VerificarConsentimentoCheckin } from "../../modulos/bem-estar/servico";
import { criarClienteConsentimentoCheckin } from "../../modulos/privacidade/rotas-transacionais";
import type { TransacaoComContexto } from "../banco/servico";

export const verificarConsentimentoBemEstar = ((
  tx: TransacaoComContexto,
  consentimentoId: ConsentimentoId,
) =>
  criarClienteConsentimentoCheckin(tx)(
    consentimentoId,
  )) satisfies VerificarConsentimentoCheckin;
