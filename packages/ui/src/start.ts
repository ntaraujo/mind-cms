import { createStart } from "@tanstack/react-start";

/**
 * Sem SSR de dados: no modo mock, o "servidor" do contrato vive na aba do
 * aluno, então carregar dados no servidor misturaria sessões. O documento
 * (shell) continua vindo do servidor.
 */
export const startInstance = createStart(() => ({ defaultSsr: false }));
