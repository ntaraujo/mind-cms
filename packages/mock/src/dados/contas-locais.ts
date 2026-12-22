import { criarUsuariosMock as criarContas } from "./contas";

export * from "./contas";

declare const __HASHES_DEMO_LOCAL__: readonly (readonly [string, string])[];

export const criarUsuariosMock = (
  ...entrada: Parameters<typeof criarContas>
) => {
  const hashes = new Map(__HASHES_DEMO_LOCAL__);
  return criarContas(...entrada).map((conta) => {
    const senhaHash = hashes.get(conta.email);
    return senhaHash === undefined ? conta : { ...conta, senhaHash };
  });
};
