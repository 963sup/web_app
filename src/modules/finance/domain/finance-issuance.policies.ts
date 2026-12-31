export function canIssueContribution(
  configuredIssuer: string | undefined,
  actorAccountId: string,
  active: boolean,
): boolean {
  return (
    active &&
    Boolean(
      configuredIssuer &&
      configuredIssuer.trim() === configuredIssuer &&
      actorAccountId === configuredIssuer,
    )
  )
}
