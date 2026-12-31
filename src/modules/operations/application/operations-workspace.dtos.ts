export type LocationPolicy = {
  mode: 'unrestricted' | 'location_required' | 'geofence_required'
  maxAccuracy: number
  latitude?: number
  longitude?: number
  radius?: number
}
type SalaryBandRow = {
  jobGradeId: string
  minimum: number
  midpoint: number
  maximum: number
}
export type WorkforceView = {
  activeLocationPolicy: LocationPolicy | null
  settlementRows: Array<{
    attendanceId: string
    label: string
    amount: number
    canDecide: boolean
    canPay: boolean
  }>
  completedAttendances: Array<{ id: string; label: string; clockInAt: number; clockOutAt: number }>
  members: Array<{ id: string; label: string }>
  attendance: { organizationId: string; clockInAt: number } | null
  grades: Array<{ id: string; code: string; name: string }>
  bands?: Array<SalaryBandRow>
  salaryRequests: Array<{
    id: string
    jobGradeId: string
    minimum: number
    midpoint: number
    maximum: number
  }>
  compensationRequests: Array<{
    id: string
    accountId: string
    label: string
    jobGradeId: string
    rate: number
    effectiveFrom: number
  }>
}
