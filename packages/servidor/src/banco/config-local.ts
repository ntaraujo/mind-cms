import { Data, Effect } from "effect";

export const hostPostgresLocal = "127.0.0.1";
export const portaPostgresLocal = 55432;

/** MIND_ISSUE ausente ou sem o número da issue em andamento. */
export class MindIssueInvalida extends Data.TaggedError("MindIssueInvalida")<{
  readonly valor: string | undefined;
}> {}

export const nomeBancoDaIssue = (
  issue: string | undefined,
): Effect.Effect<string, MindIssueInvalida> =>
  issue === undefined ||
  issue !== issue.trim() ||
  !/^[1-9][0-9]{0,9}$/.test(issue)
    ? Effect.fail(new MindIssueInvalida({ valor: issue }))
    : Effect.succeed(`mind_cms_issue_${issue}`);
