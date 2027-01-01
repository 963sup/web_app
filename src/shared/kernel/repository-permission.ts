const baseLevels = ['read', 'triage', 'moderate', 'write'] as const
export const baseOptions = ['none', ...baseLevels] as const
export const roles = [...baseLevels, 'maintain', 'admin'] as const
export type Level = (typeof roles)[number]
export type BasePermission = (typeof baseOptions)[number]
