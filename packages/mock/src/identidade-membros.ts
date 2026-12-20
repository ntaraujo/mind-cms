import { contrato, type MembroDaEmpresa } from "@mind/contrato";

import type { Definidores } from "./contexto";
import { vinculosDaPessoa, type PessoaMock } from "./identidade-navegador";
import type { SaidaEventos } from "./saida";

export const criarRotaMembrosDaEmpresaMock = (
  autenticada: Definidores["autenticada"],
  listarPessoas: () => readonly PessoaMock[],
  saida: Pick<SaidaEventos, "registrar">,
) =>
  autenticada(contrato.identidade.membrosDaEmpresa).handler(
    ({ context, errors }) => {
      const registrar = (acao: "acesso_negado" | "leitura_sensivel") =>
        saida.registrar(context.empresaId, new Date(), {
          tipo: "auditoria.registro_solicitado",
          payload: {
            usuarioId: context.usuarioId,
            acao,
            recurso: "identidade.membrosDaEmpresa",
          },
        });
      if (!context.papeis.includes("admin")) {
        registrar("acesso_negado");
        throw errors.SEM_PERMISSAO();
      }

      const membros: MembroDaEmpresa[] = [];
      for (const usuario of listarPessoas()) {
        const vinculo = vinculosDaPessoa(usuario).find(
          (atual) => atual.empresaId === context.empresaId,
        );
        if (vinculo === undefined) continue;
        const papeis = vinculo.papeis.filter((papel) => papel !== "plataforma");
        if (papeis.length === 0) continue;
        membros.push({
          usuarioId: usuario.id,
          nome: usuario.nome,
          email: usuario.email,
          papeis,
          cargo: usuario.perfil === null ? null : usuario.perfil.cargo,
        });
      }
      registrar("leitura_sensivel");
      return membros;
    },
  );
