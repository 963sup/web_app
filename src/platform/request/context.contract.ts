export type Principal = Readonly<{ userId: string }>

export type RequestContext = Readonly<{
  requestId: string
  principal: Principal | null
}>
