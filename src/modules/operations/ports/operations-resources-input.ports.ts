export type ResourceInput = {
  cursor?: string
  action?: string
  id?: string
  requestId?: string
  name?: string
  target?: string
  destination?: string
  start?: number
  end?: number
  amount?: number
  currency?: string
  body?: string
  version?: number
  seats?: number
}

type Write = { requestId: string }
type Reference = { id: string }
type Window = { name: string; start: number; end: number }
type Amount = { amount: number; currency: string }
type Variant =
  | ({ action: 'budget' } & Write & Window & Amount)
  | ({ action: 'fund'; destination: string } & Write & Reference & Amount)
  | ({ action: 'unfund' | 'seat' | 'unseat'; target: string } & Write & Reference)
  | ({ action: 'closeBudget' | 'terminateLicense' } & Write & Reference)
  | ({ action: 'balance' | 'entitlement' | 'availability' | 'funds' } & Reference)
  | ({ action: 'license'; seats: number } & Write & Window)
  | ({ action: 'publish'; body: string; version: number; destination: string } & Write & Reference)
  | ({ action: 'document'; name: string; body: string; destination: string } & Write)
  | ({ action: 'archive'; destination: string } & Write & Reference)
  | ({ action: 'version'; version?: number; destination: string } & Reference)
  | { action: 'documents'; destination: string }
  | { action: 'licenses' | 'budgets' }
type Strict<T> = T extends Variant
  ? T &
      Partial<Record<Exclude<keyof ResourceInput, keyof T | 'cursor'>, never>> & { cursor?: string }
  : never
export type ResourceCommand = Strict<Variant>
