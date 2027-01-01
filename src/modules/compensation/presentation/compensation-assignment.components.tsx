import { Input } from '@/interfaces/shadcn/input'

export function reviewAssignmentPay({
  policyId,
  quotes,
  previousRate = 0,
  user,
  code,
}: {
  policyId?: string | undefined
  quotes?: ReadonlyArray<{ jobCode: string; rate: number }> | undefined
  previousRate?: number | undefined
  user: string
  code: string
}) {
  if (!policyId) return { notice: <p>尚無生效政策，此次只記錄任職。</p>, blocked: false }
  const rate = quotes?.find((q) => q.jobCode === code)?.rate
  if (!rate) return { notice: <p>須先核准此團隊的基薪。</p>, blocked: true }
  return {
    blocked: false,
    readQuote(data: FormData) {
      const consent = data.get('consent')
      return { policyId, rate, previousRate, consent: typeof consent === 'string' ? consent : '' }
    },
    notice: (
      <div key={JSON.stringify([user, code, previousRate, rate, policyId])}>
        <p className="rounded-lg bg-muted p-3 text-sm tabular-nums" aria-live="polite">
          {previousRate
            ? `每小時 ${previousRate} → ${rate}（差額 ${rate - previousRate}）`
            : '預計時薪 · ' + rate.toLocaleString('zh-TW')}
        </p>
        {rate < previousRate && (
          <label>
            降薪，請先取得必要同意
            <Input
              name="consent"
              aria-label="降薪同意紀錄編號"
              required
              pattern=".*\S.*"
              placeholder="同意紀錄編號"
            />
          </label>
        )}
      </div>
    ),
  }
}
