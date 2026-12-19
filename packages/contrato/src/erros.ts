export const errosBase = {
  NAO_AUTENTICADO: { status: 401, message: "Não autenticado" },
  SEM_PERMISSAO: { status: 403, message: "Sem permissão" },
  NAO_ENCONTRADO: { status: 404, message: "Não encontrado" },
  ENTRADA_INVALIDA: { status: 400, message: "Entrada inválida" },
  CONFLITO: { status: 409, message: "Conflito" },
} as const;
