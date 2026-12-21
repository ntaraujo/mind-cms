import type { criarRotasBemEstar } from "../../modulos/bem-estar/rotas";
import { criarClienteConsentimentoCheckin } from "../../modulos/privacidade/rotas-transacionais";

export const verificarConsentimento: Parameters<
  typeof criarRotasBemEstar
>[3] = (tx, consentimentoId) =>
  criarClienteConsentimentoCheckin(tx)(consentimentoId);
