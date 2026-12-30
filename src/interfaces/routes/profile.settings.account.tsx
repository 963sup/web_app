import { createFileRoute } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import { IdentityHandleForm } from '../../modules/identity/presentation/identity-handle.components'
import { identitySessionQueryKey } from '../../modules/identity/presentation/identity-session.query-options'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useInvalidateWorkspace } from './-workspace'

export const Route = createFileRoute('/profile/settings/account')({ component: Account })
function Account() {
  const client = useQueryClient()
  const invalidate = useInvalidateWorkspace()
  return (
    <PageLayout
      crumbs={[
        { label: '我的', to: '/profile' },
        { label: '設定', to: '/profile/settings' },
        { label: '帳號' },
      ]}
    >
      <Login
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => (
          <section
            key={account.userId}
            className="mx-auto grid w-full max-w-xl gap-4 rounded-xl border bg-card p-4"
          >
            <h1 className="text-lg font-semibold">
              {account.handle ? '變更個人代號' : '設定個人代號'}
            </h1>
            {account.handle && <p className="text-sm wrap-anywhere">目前代號 @{account.handle}</p>}
            <p className="text-sm text-muted-foreground">
              {account.handle
                ? '變更代號會改變個人空間網址，舊代號將開放他人使用。'
                : '個人代號會用於公開的 @提及與個人空間網址。'}
            </p>
            <IdentityHandleForm
              currentHandle={account.handle ?? null}
              onClaim={async (handle) => {
                const result = await callWorkspace<{ handle: string }>({
                  op: 'claimHandle',
                  handle,
                })
                await client.invalidateQueries({ queryKey: identitySessionQueryKey })
                invalidate()
                return result
              }}
            />
          </section>
        )}
      />
    </PageLayout>
  )
}
