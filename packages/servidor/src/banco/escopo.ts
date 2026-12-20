import { sql } from "drizzle-orm";

export const escopoDoContexto = sql`current_setting('app.escopo', true)`;
export const escopoConfirmacaoIndexacaoTutor = "tutor-confirmacao-plataforma";
