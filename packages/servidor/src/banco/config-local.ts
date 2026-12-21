export const hostPostgresLocal = "127.0.0.1";
export const portaPostgresLocal = 55432;

export const nomeBancoDaIssue = (issue: string | undefined): string => {
  if (
    issue === undefined ||
    issue !== issue.trim() ||
    !/^[1-9][0-9]{0,9}$/.test(issue)
  ) {
    throw new Error("MIND_ISSUE deve conter o número da issue em andamento");
  }
  return `mind_cms_issue_${issue}`;
};
