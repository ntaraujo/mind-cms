import { certificadoIdSchema } from "@mind/contrato";

import type { certificados } from "../../servidor/modulos/progresso/schema";
import type { montarHistoriaDemonstracao } from "./historia";

type Historia = Awaited<ReturnType<typeof montarHistoriaDemonstracao>>;

export const projetarCertificadosDemonstracao = (
  historia: Historia,
  progresso: Historia["progresso"][number],
  pessoa: string,
) => {
  const { empresaId, usuarioId, jornadaId, matricula } = progresso;
  if (matricula.concluidaEm === null) return [];
  const empresa = historia.empresas.find((item) => item.id === empresaId);
  if (empresa === undefined) throw new Error(`Empresa ausente: ${empresaId}`);
  const curso = historia.publicacao.cursosPublicados.find(
    (item) => item.id === matricula.cursoId,
  );
  if (curso === undefined)
    throw new Error(`Curso publicado ausente: ${matricula.cursoId}`);
  const jornada = historia.publicacao.jornadas.find(
    (item) => item.id === jornadaId,
  );
  if (jornada === undefined) throw new Error(`Jornada ausente: ${jornadaId}`);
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
  const cursoChave = identificador("curso", curso.id);
  const resultado: (typeof certificados.$inferInsert)[] = [
    {
      id: certificadoIdSchema.parse(cursoChave),
      empresaId,
      usuarioId,
      tipo: "curso",
      cursoId: curso.id,
      jornadaId: null,
      codigoSelo: cursoChave,
      titulo: curso.dados.titulo,
      pessoa,
      emitidoEm: new Date(matricula.concluidaEm),
    } satisfies typeof certificados.$inferInsert,
  ];
  const cursosElegiveis = historia.publicacao.cursosPublicados.filter(
    (item) =>
      item.jornadaId === jornadaId &&
      (empresa.pacote.jornadas.includes(jornadaId) ||
        empresa.pacote.cursos.includes(item.id)),
  );
  const concluidas = historia.progresso.filter(
    (item) =>
      item.empresaId === empresaId &&
      item.usuarioId === usuarioId &&
      item.jornadaId === jornadaId &&
      item.matricula.concluidaEm !== null &&
      cursosElegiveis.some(
        (elegivel) => elegivel.id === item.matricula.cursoId,
      ),
  );
  if (
    cursosElegiveis.length > 0 &&
    cursosElegiveis.every((item) =>
      concluidas.some((concluida) => concluida.matricula.cursoId === item.id),
    )
  ) {
    const ultima = concluidas
      .toSorted((a, b) => {
        const dataA = a.matricula.concluidaEm;
        const dataB = b.matricula.concluidaEm;
        if (dataA === null || dataB === null)
          throw new Error("Conclusão histórica ausente");
        const ordem = dataA.localeCompare(dataB);
        return ordem === 0
          ? a.matricula.cursoId.localeCompare(b.matricula.cursoId)
          : ordem;
      })
      .at(-1);
    if (ultima === undefined) throw new Error("Conclusão de jornada ausente");
    if (ultima.matricula.id === matricula.id) {
      const jornadaChave = identificador("jornada", jornadaId);
      resultado.push({
        id: certificadoIdSchema.parse(jornadaChave),
        empresaId,
        usuarioId,
        tipo: "jornada",
        cursoId: null,
        jornadaId,
        codigoSelo: jornadaChave,
        titulo: `Jornada ${jornada.dados.nome}`,
        pessoa,
        emitidoEm: new Date(matricula.concluidaEm),
      });
    }
  }
  return resultado;
};
