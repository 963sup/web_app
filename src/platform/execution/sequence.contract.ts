export type SequenceStore = {
  next: (scope: string) => Promise<number>
}
