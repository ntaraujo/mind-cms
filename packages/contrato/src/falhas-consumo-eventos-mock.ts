import type { FalhaIndexacaoTutorMock } from "./falhas-indexacao-tutor-mock";

export type FalhaConsumoEventoMock =
  | FalhaIndexacaoTutorMock
  | {
      readonly _tag: "FalhaPresencaProgressoMock";
      readonly causa: ErrorOptions["cause"];
    }
  | {
      readonly _tag: "FalhaRecomendacaoMock";
      readonly causa: ErrorOptions["cause"];
    };
