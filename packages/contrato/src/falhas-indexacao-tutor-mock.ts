import type { EventoDominio } from "./eventos";
import type { AulaId } from "./ids";

export type FalhaIndexacaoTutorMock =
  | {
      readonly _tag: "FalhaLeituraAulaTutorMock";
      readonly causa: ErrorOptions["cause"];
    }
  | {
      readonly _tag: "FalhaLeituraDocumentoTutorMock";
      readonly causa: ErrorOptions["cause"];
    }
  | {
      readonly _tag: "TranscricaoTutorMockIndisponivel";
      readonly aulaId: AulaId;
    }
  | {
      readonly _tag: "TentativaTutorMockSubstituida";
      readonly eventoId: EventoDominio["id"];
    };
