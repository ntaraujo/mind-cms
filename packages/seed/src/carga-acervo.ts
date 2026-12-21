import { Effect } from "effect";

import {
  aulasConteudo,
  aulasPublicadas,
  aulasTopologiaPublicada,
  cursosConteudo,
  cursosPublicados,
  documentosConteudo,
  documentosPublicados,
  jornadasConteudo,
  modulosConteudo,
  modulosPublicados,
  versoesAula,
  versoesDocumento,
} from "../../servidor/modulos/conteudo/schema";
import type { TransacaoComContexto } from "../../servidor/src/banco/servico";
import type { mapearAcervoParaPublicacao } from "./acervo-publicacao";

export const gravarAcervoDemonstracao = (
  tx: TransacaoComContexto,
  acervo: Effect.Success<ReturnType<typeof mapearAcervoParaPublicacao>>,
) =>
  Effect.gen(function* () {
    for (const linha of acervo.jornadas)
      yield* tx.consultas.insert(jornadasConteudo).values(linha);
    for (const linha of acervo.cursos)
      yield* tx.consultas.insert(cursosConteudo).values(linha);
    for (const linha of acervo.cursosPublicados)
      yield* tx.consultas.insert(cursosPublicados).values(linha);
    for (const linha of acervo.modulos)
      yield* tx.consultas.insert(modulosConteudo).values(linha);
    for (const linha of acervo.modulosPublicados)
      yield* tx.consultas.insert(modulosPublicados).values(linha);
    for (const linha of acervo.aulas)
      yield* tx.consultas.insert(aulasConteudo).values(linha);
    for (const linha of acervo.versoesAula)
      yield* tx.consultas.insert(versoesAula).values(linha);
    for (const linha of acervo.aulasPublicadas.filter(
      ({ aulaId }) =>
        !acervo.aulasPublicadasPosteriormente.includes(aulaId) &&
        !acervo.aulasGravacaoPublicadasPosteriormente.includes(aulaId),
    ))
      yield* tx.consultas.insert(aulasPublicadas).values(linha);
    for (const linha of acervo.aulasTopologiaPublicada.filter(
      ({ aulaId }) =>
        !acervo.aulasPublicadasPosteriormente.includes(aulaId) &&
        !acervo.aulasGravacaoPublicadasPosteriormente.includes(aulaId),
    ))
      yield* tx.consultas.insert(aulasTopologiaPublicada).values(linha);
    for (const linha of acervo.documentos)
      yield* tx.consultas.insert(documentosConteudo).values(linha);
    for (const linha of acervo.versoesDocumento)
      yield* tx.consultas.insert(versoesDocumento).values(linha);
    for (const linha of acervo.documentosPublicados)
      yield* tx.consultas.insert(documentosPublicados).values(linha);
  });

export const gravarPublicacaoGravacaoDemonstracao = (
  tx: TransacaoComContexto,
  acervo: Effect.Success<ReturnType<typeof mapearAcervoParaPublicacao>>,
) =>
  Effect.gen(function* () {
    for (const linha of acervo.aulasPublicadas.filter(({ aulaId }) =>
      acervo.aulasGravacaoPublicadasPosteriormente.includes(aulaId),
    ))
      yield* tx.consultas.insert(aulasPublicadas).values(linha);
    for (const linha of acervo.aulasTopologiaPublicada.filter(({ aulaId }) =>
      acervo.aulasGravacaoPublicadasPosteriormente.includes(aulaId),
    ))
      yield* tx.consultas.insert(aulasTopologiaPublicada).values(linha);
  });

export const gravarPublicacaoPosteriorDemonstracao = (
  tx: TransacaoComContexto,
  acervo: Effect.Success<ReturnType<typeof mapearAcervoParaPublicacao>>,
) =>
  Effect.gen(function* () {
    for (const linha of acervo.aulasPublicadas.filter(({ aulaId }) =>
      acervo.aulasPublicadasPosteriormente.includes(aulaId),
    ))
      yield* tx.consultas.insert(aulasPublicadas).values(linha);
    for (const linha of acervo.aulasTopologiaPublicada.filter(({ aulaId }) =>
      acervo.aulasPublicadasPosteriormente.includes(aulaId),
    ))
      yield* tx.consultas.insert(aulasTopologiaPublicada).values(linha);
  });
