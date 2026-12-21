import type { ReactNode } from "react";
import {
  CalendarClock,
  EyeOff,
  ScanText,
  Trash2,
  UserRound,
} from "lucide-react";

import { Campo } from "@/componentes/plataforma/campo";
import { Input } from "@/componentes/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/componentes/ui/toggle-group";
import { plural } from "@/lib/formato";

/** Prazos comuns, para escolher com um toque; qualquer outro vai no campo. */
const prazosComuns: readonly {
  readonly dias: number;
  readonly rotulo: string;
}[] = [
  { dias: 30, rotulo: "30 dias" },
  { dias: 90, rotulo: "90 dias" },
  { dias: 180, rotulo: "180 dias" },
  { dias: 365, rotulo: "1 ano" },
];

/** Os dias digitados, quando formam um prazo que o contrato aceita. */
export const diasValidos = (texto: string): number | null => {
  const dias = Number(texto);
  return texto.trim() !== "" && Number.isInteger(dias) && dias > 0
    ? dias
    : null;
};

/** Campo dos dias de retenção, com atalhos para os prazos comuns. */
export function CampoRetencao({
  id,
  dias,
  aoMudar,
  desabilitado,
}: {
  id: string;
  dias: string;
  aoMudar: (dias: string) => void;
  desabilitado: boolean;
}) {
  const atual = diasValidos(dias);
  return (
    <Campo
      id={id}
      rotulo="Guardar as conversas do tutor por"
      dica="Em dias, contados a partir do começo de cada conversa."
    >
      <div className="flex flex-col gap-3">
        <ToggleGroup
          type="single"
          aria-label="Prazos comuns"
          value={atual === null ? "" : String(atual)}
          disabled={desabilitado}
          onValueChange={(valor) => {
            if (valor !== "") aoMudar(valor);
          }}
          variant="outline"
          size="sm"
          spacing={1}
          className="flex-wrap justify-start"
        >
          {prazosComuns.map((prazo) => (
            <ToggleGroupItem key={prazo.dias} value={String(prazo.dias)}>
              {prazo.rotulo}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="flex items-center gap-3">
          <Input
            id={id}
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            required
            disabled={desabilitado}
            aria-describedby={`${id}-dica`}
            value={dias}
            onChange={(evento) => aoMudar(evento.target.value)}
            className="max-w-32"
          />
          <span className="font-bold text-muted-foreground">dias</span>
        </div>
      </div>
    </Campo>
  );
}

function Fato({ icone, children }: { icone: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-redondo bg-background [&_svg]:size-4"
      >
        {icone}
      </span>
      <span className="pt-1.5">{children}</span>
    </li>
  );
}

/**
 * O que a retenção significa para o aluno e para a empresa, em linguagem de
 * gente. `dias` é o prazo que vai valer, ou null enquanto o campo não forma
 * um prazo.
 */
export function ExplicacaoRetencao({ dias }: { dias: number | null }) {
  return (
    <ul className="flex flex-col gap-4 text-sm leading-relaxed">
      <Fato icone={<Trash2 />}>
        {dias === null
          ? "Cada conversa com o tutor é apagada sozinha quando o prazo vence, contado do dia em que ela começou."
          : `Cada conversa com o tutor é apagada sozinha ${plural(dias, "dia", "dias")} depois de começar.`}
      </Fato>
      <Fato icone={<UserRound />}>
        O aluno pode apagar qualquer conversa antes disso, quando quiser.
      </Fato>
      <Fato icone={<EyeOff />}>
        A empresa nunca lê as conversas. O painel do admin mostra só números de
        grupos com 5 pessoas ou mais.
      </Fato>
      <Fato icone={<ScanText />}>
        Nome, CPF, e-mail, telefone, endereço e relatos de saúde são mascarados
        antes de a pergunta chegar ao modelo de IA.
      </Fato>
      <Fato icone={<CalendarClock />}>
        Mudar o prazo vale para as conversas novas. As que já existem mantêm o
        prazo com que começaram.
      </Fato>
    </ul>
  );
}
