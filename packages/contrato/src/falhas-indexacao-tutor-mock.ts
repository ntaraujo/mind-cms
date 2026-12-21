import type { EventoDominio } from "./eventos";
import type { AulaId, VersaoConteudoId } from "./ids";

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
      readonly versaoId: VersaoConteudoId;
    }
  | {
      readonly _tag: "PublicacaoTutorMockAlterada";
      readonly eventoId: EventoDominio["id"];
      readonly versaoLidaId: VersaoConteudoId;
      readonly versaoAtualId: VersaoConteudoId;
    };
