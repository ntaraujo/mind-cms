import {
  perfilAlunoSchema,
  type ParticipantesDemonstracao,
} from "@mind/contrato";
import { Data, Effect } from "effect";

/** O participante de demonstração não tem o cargo de que o perfil precisa. */
export class CargoDemonstracaoAusenteMock extends Data.TaggedError(
  "CargoDemonstracaoAusenteMock",
)<{
  readonly usuarioId: ParticipantesDemonstracao[number]["membro"]["usuarioId"];
}> {}

export const perfilMarina = perfilAlunoSchema.parse({
  cargo: "Coordenadora de operações",
  lidera: true,
  objetivos: ["decidir-sob-pressao", "fortalecer-o-time"],
  tema: "conversas-e-conflito",
});

export const montarPerfisIniciaisDemonstracao = (
  participantes: ParticipantesDemonstracao,
) =>
  Effect.forEach(participantes, ({ empresaId, membro }) => {
    const { usuarioId, cargo } = membro;
    if (cargo === null)
      return Effect.fail(new CargoDemonstracaoAusenteMock({ usuarioId }));

    const lidera =
      /^(Coordenador|Coordenadora|Supervisor|Supervisora|Gerente|Líder)/.test(
        cargo,
      );
    const pessoas = /pessoas|atendimento|clientes/i.test(cargo);
    const perfil = perfilAlunoSchema.parse({
      cargo,
      lidera,
      objetivos: lidera
        ? ["decidir-sob-pressao", "fortalecer-o-time"]
        : pessoas
          ? ["dar-e-receber-feedback", "ritmo-sustentavel"]
          : ["proteger-o-foco", "ritmo-sustentavel"],
      tema: lidera
        ? "time-e-confianca"
        : pessoas
          ? "conversas-e-conflito"
          : "foco-e-energia",
    });
    return Effect.succeed({ empresaId, usuarioId, perfil });
  });
