import { certificadoIdSchema } from "@mind/contrato";

import type { certificados } from "../../servidor/modulos/progresso/schema";
import type { HistoriaDemonstracao } from "./historia";

type Historia = HistoriaDemonstracao;

export const projetarCertificadosDemonstracao = (
  historia: Historia,
  progresso: Historia["progresso"][number],
  pessoa: string,
) => {
  const { empresaId, usuarioId, jornadaId, matricula } = progresso;
  const concluidaEm = matricula.concluidaEm;
  if (concluidaEm === null) return [];
  const identificador = (tipo: "curso" | "jornada", alvo: string) =>
    encodeURIComponent(
      JSON.stringify([
        "certificado-demonstracao",
        empresaId,
        usuarioId,
        tipo,
        alvo,
      ]),
    );
  // O selo aparece para a pessoa e vai no link público, então segue o formato
  // curto dos selos emitidos (TRL-…), derivado da chave. O mock usa a mesma
  // conta (packages/mock/src/estado.ts), para os selos baterem.
  const selo = (tipo: "curso" | "jornada", alvo: string) => {
    let hash = 0x811c9dc5;
    for (const caractere of identificador(tipo, alvo)) {
      hash ^= caractere.charCodeAt(0);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return `TRL-DEMO-${hash.toString(36).toUpperCase().padStart(7, "0")}`;
  };
  return historia.empresas
    .filter((item) => item.id === empresaId)
    .flatMap((empresa) =>
      historia.publicacao.cursosPublicados
        .filter((item) => item.id === matricula.cursoId)
        .flatMap((curso) =>
          historia.publicacao.jornadas
            .filter((item) => item.id === jornadaId)
            .flatMap((jornada) => {
              const cursoChave = identificador("curso", curso.id);
              const resultado: (typeof certificados.$inferInsert)[] = [
                {
                  id: certificadoIdSchema.parse(cursoChave),
                  empresaId,
                  usuarioId,
                  tipo: "curso",
                  cursoId: curso.id,
                  jornadaId: null,
                  codigoSelo: selo("curso", curso.id),
                  titulo: curso.dados.titulo,
                  pessoa,
                  emitidoEm: new Date(concluidaEm),
                } satisfies typeof certificados.$inferInsert,
              ];
              const cursosElegiveis =
                historia.publicacao.cursosPublicados.filter(
                  (item) =>
                    item.jornadaId === jornadaId &&
                    (empresa.pacote.jornadas.includes(jornadaId) ||
                      empresa.pacote.cursos.includes(item.id)),
                );
              const concluidas = historia.progresso.flatMap((item) =>
                item.empresaId === empresaId &&
                item.usuarioId === usuarioId &&
                item.jornadaId === jornadaId &&
                item.matricula.concluidaEm !== null &&
                cursosElegiveis.some(
                  (elegivel) => elegivel.id === item.matricula.cursoId,
                )
                  ? [
                      {
                        matriculaId: item.matricula.id,
                        cursoId: item.matricula.cursoId,
                        concluidaEm: item.matricula.concluidaEm,
                      },
                    ]
                  : [],
              );
              const ultima = concluidas
                .toSorted((a, b) => {
                  const ordem = a.concluidaEm.localeCompare(b.concluidaEm);
                  return ordem === 0
                    ? a.cursoId.localeCompare(b.cursoId)
                    : ordem;
                })
                .at(-1);
              if (
                cursosElegiveis.length > 0 &&
                cursosElegiveis.every((item) =>
                  concluidas.some((concluida) => concluida.cursoId === item.id),
                ) &&
                ultima !== undefined &&
                ultima.matriculaId === matricula.id
              ) {
                const jornadaChave = identificador("jornada", jornadaId);
                resultado.push({
                  id: certificadoIdSchema.parse(jornadaChave),
                  empresaId,
                  usuarioId,
                  tipo: "jornada",
                  cursoId: null,
                  jornadaId,
                  codigoSelo: selo("jornada", jornadaId),
                  titulo: `Jornada ${jornada.dados.nome}`,
                  pessoa,
                  emitidoEm: new Date(concluidaEm),
                });
              }
              return resultado;
            }),
        ),
    );
};
