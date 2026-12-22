import { pgRole } from "drizzle-orm/pg-core";

export const papelAplicacao = pgRole("mind_app");
export const leitorVinculo = pgRole("mind_identidade_vinculo");
export const emissorVinculo = pgRole("mind_dispatcher_vinculo");
