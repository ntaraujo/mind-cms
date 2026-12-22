import {
  contrato,
  marcaAuditoria,
  cargosAdministrativosContrato,
  type MembroDaEmpresa,
} from "@mind/contrato";
import { Effect } from "effect";

import type { Definidores } from "./contexto";
import { vinculosDaPessoa, type PessoaMock } from "./identidade-navegador";
import type { criarMockPerfilInicial } from "./perfil-inicial";
import type { SaidaEventos } from "./saida";

export const criarRotaMembrosDaEmpresaMock = (
  autenticada: Definidores["autenticada"],
  listarPessoas: () => readonly PessoaMock[],
  saida: Pick<SaidaEventos, "registrar">,
  lerPerfil: ReturnType<typeof criarMockPerfilInicial>["ler"],
) =>
  autenticada(contrato.identidade.membrosDaEmpresa).handler(
    ({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const registrar = (acao: "acesso_negado" | "leitura_sensivel") =>
            saida.registrar(context.empresaId, new Date(), {
              tipo: "auditoria.registro_solicitado",
              payload: {
                usuarioId: context.usuarioId,
                acao,
                recurso:
                  contrato.identidade.membrosDaEmpresa[marcaAuditoria].recurso,
              },
            });
          if (!context.papeis.includes("admin")) {
            registrar("acesso_negado");
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }

          registrar("leitura_sensivel");
          saida.registrar(context.empresaId, new Date(), {
            tipo: "auditoria.registro_solicitado",
            payload: {
              usuarioId: context.usuarioId,
              acao: "leitura_sensivel",
              recurso: cargosAdministrativosContrato[marcaAuditoria].recurso,
            },
          });
          const membros: MembroDaEmpresa[] = [];
          for (const usuario of listarPessoas()) {
            const vinculo = vinculosDaPessoa(usuario).find(
              (atual) => atual.empresaId === context.empresaId,
            );
            if (vinculo === undefined) continue;
            const papeis = vinculo.papeis.filter(
              (papel) => papel !== "plataforma",
            );
            if (papeis.length === 0) continue;
            const perfil = lerPerfil(context.empresaId, usuario.id);
            membros.push({
              usuarioId: usuario.id,
              nome: usuario.nome,
              email: usuario.email,
              papeis,
              cargo:
                perfil.estado === "respondido" ? perfil.perfil.cargo : null,
            });
          }
          return membros;
        }),
      ),
  );
