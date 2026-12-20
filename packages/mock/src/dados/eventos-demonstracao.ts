/** Identidades de demonstração usadas pela agenda e pela projeção de presença. */
export const eventosDemonstracao = {
  lumen: {
    passada: { id: "evento-decidir-incompleto", jornada: "flow" },
    online: { id: "evento-conversas-ao-vivo", jornada: "flow" },
    presencial: { id: "evento-oficina-foco", jornada: "flow" },
  },
  ponte: {
    passada: { id: "evento-feedback-em-equipe", jornada: "mastery" },
    online: { id: "evento-riscos-conversa-aberta", jornada: "focus" },
    presencial: { id: "evento-seguranca-presencial", jornada: "mastery" },
  },
} as const;
