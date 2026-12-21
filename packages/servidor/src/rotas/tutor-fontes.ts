import type { CursoId, FontesPublicadas } from "@mind/contrato";

import type { AutorizacaoIndiceTutor } from "../../modulos/tutor/portas";

export const projetarFontesTutor = (fontes: FontesPublicadas) =>
  ({
    versoesAulaPorId: Object.fromEntries(
      fontes.aulas.map(({ aulaId, versaoId, cursoId }) => [
        aulaId,
        [versaoId, cursoId] satisfies [string, CursoId],
      ]),
    ),
    versoesDocumentoPorId: Object.fromEntries(
      fontes.documentos.map(({ documentoId, versaoId }) => [
        documentoId,
        versaoId,
      ]),
    ),
  }) satisfies AutorizacaoIndiceTutor;
