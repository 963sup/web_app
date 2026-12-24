export type EnterpriseScope = {
  resolve: (
    org: string,
    actor: string,
  ) => Promise<{ link: string; member: boolean; teams: Array<string> } | null>
  team: (org: string, name: string) => Promise<string | null>
}
