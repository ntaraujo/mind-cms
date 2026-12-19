-- O Drizzle define ENABLE ROW LEVEL SECURITY e as políticas no schema.
-- FORCE aplica as políticas também ao proprietário das tabelas.
ALTER TABLE "metricas_conclusoes_aula" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "metricas_conclusoes_curso" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "metricas_dashboard_cache" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "metricas_inicios_aula" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "metricas_inscricoes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "metricas_matriculas" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "metricas_presencas" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "metricas_respostas_tutor" FORCE ROW LEVEL SECURITY;
