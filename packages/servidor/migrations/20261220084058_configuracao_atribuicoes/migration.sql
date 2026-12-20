ALTER TABLE "sobrescritas_configuracao" ADD COLUMN "id" text;--> statement-breakpoint
ALTER TABLE "sobrescritas_configuracao" ADD COLUMN "objeto" text GENERATED ALWAYS AS (case registro -> 'dado' -> 'valor' -> 'objeto' ->> 'tipo'
      when 'curso' then 'curso:' || (registro -> 'dado' -> 'valor' -> 'objeto' ->> 'cursoId')
      when 'jornada' then 'jornada:' || (registro -> 'dado' -> 'valor' -> 'objeto' ->> 'jornadaId')
      else null end) STORED;--> statement-breakpoint
ALTER TABLE "sobrescritas_configuracao" ADD PRIMARY KEY ("id");--> statement-breakpoint
ALTER TABLE "sobrescritas_configuracao" DROP CONSTRAINT "sobrescritas_configuracao_alvo_unico";--> statement-breakpoint
ALTER TABLE "sobrescritas_configuracao" ADD CONSTRAINT "sobrescritas_configuracao_alvo_unico" UNIQUE NULLS NOT DISTINCT("chave","camada","empresa_id","alvo_id","objeto");