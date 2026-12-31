export type GradeReader = {
  grade: (
    organizationId: string,
    id: string,
  ) => Promise<{ id: string; organizationId: string; archived: boolean } | null>
}
