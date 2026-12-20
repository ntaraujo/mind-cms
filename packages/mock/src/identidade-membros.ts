import { contrato, type MembroDaEmpresa } from "@mind/contrato";

import type { Definidores } from "./contexto";
import type { UsuarioMock } from "./dados/contas";
import type { SaidaEventos } from "./saida";

export const criarRotaMembrosDaEmpresaMock = (
  autenticada: Definidores["autenticada"],
  usuarios: readonly UsuarioMock[],
  saida: Pick<SaidaEventos, "registrar">,
) =>
  autenticada(contrato.identidade.membrosDaEmpresa).handler(
    ({ context, errors }) => {
      if (!context.papeis.includes("admin")) {
        saida.registrar(context.empresaId, new Date(), {
          tipo: "auditoria.registro_solicitado",
          payload: {
            usuarioId: context.usuarioId,
            acao: "acesso_negado",
            recurso: "identidade.membrosDaEmpresa",
          },
        });
        throw errors.SEM_PERMISSAO();
      }

      const membros: MembroDaEmpresa[] = [];
      for (const usuario of usuarios) {
        if (usuario.empresaId !== context.empresaId) continue;
        const papeis = usuario.papeis.filter((papel) => papel !== "plataforma");
        if (papeis.length === 0) continue;
        membros.push({
          usuarioId: usuario.id,
          nome: usuario.nome,
          email: usuario.email,
          papeis,
          cargo: usuario.perfil === null ? null : usuario.perfil.cargo,
        });
      }
      return membros;
    },
  );
