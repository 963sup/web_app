import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { Label } from '@/interfaces/shadcn/label'
import { useState } from 'react'

export type PublicProfile = {
  displayName: string
  statusEmoji?: string
  statusMessage?: string
  bio: string
  avatar: string
  company: string
  location: string
  website: string
}

export function PublicDetails({ profile: p }: { profile?: PublicProfile }) {
  if (!p || !(p.statusEmoji || p.statusMessage || p.bio || p.company || p.location || p.website))
    return null
  return (
    <div className="grid min-w-0 gap-1 text-sm wrap-anywhere">
      {(p.statusEmoji || p.statusMessage) && (
        <p>{[p.statusEmoji, p.statusMessage].filter(Boolean).join(' ')}</p>
      )}
      {p.bio && <p className="whitespace-pre-line">{p.bio}</p>}
      {(p.company || p.location) && (
        <p className="text-muted-foreground">
          {[p.company, p.location].filter(Boolean).join(' · ')}
        </p>
      )}
      {p.website && (
        <a
          href={p.website}
          rel="noopener noreferrer nofollow"
          target="_blank"
          className="text-primary underline"
        >
          {p.website}
        </a>
      )}
    </div>
  )
}

export function PublicEditor({
  profile,
  onSave,
}: {
  profile?: PublicProfile
  onSave: (profile: PublicProfile) => Promise<void>
}) {
  const [statusEmoji, setEmoji] = useState(profile?.statusEmoji ?? '')
  const [statusMessage, setMessage] = useState(profile?.statusMessage ?? '')
  const [avatar, setAvatar] = useState(profile?.avatar ?? '')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  return (
    <form
      className="grid gap-4 px-4 pb-6"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        const data = new FormData(e.currentTarget)
        function get(key: string) {
          const v = data.get(key)
          return typeof v === 'string' ? v.trim() : ''
        }
        setBusy(true)
        setNote('')
        try {
          await onSave({
            avatar,
            statusEmoji,
            statusMessage: statusMessage.trim(),
            displayName: get('displayName'),
            bio: get('bio'),
            company: get('company'),
            location: get('location'),
            website: get('website'),
          })
          setNote('已儲存公開資料')
        } catch {
          setNote('無法儲存，請檢查欄位或稍後再試。')
        } finally {
          setBusy(false)
        }
      }}
    >
      <fieldset className="grid gap-4" disabled={busy}>
        <fieldset className="grid gap-2">
          <legend>公開狀態</legend>
          <NativeSelect
            aria-label="狀態表情"
            value={statusEmoji}
            onChange={(e) => setEmoji(e.target.value)}
          >
            {['', '🎯', '🌴', '🏠', '🤒'].map((v) => (
              <NativeSelectOption key={v} value={v}>
                {v || '無表情'}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Input
            aria-label="狀態訊息"
            maxLength={80}
            value={statusMessage}
            onChange={(e) => setMessage(e.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setEmoji('')
              setMessage('')
            }}
          >
            清除狀態
          </Button>
        </fieldset>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-2 text-sm font-medium">頭像</legend>
          {['', '🌿', '🌊', '🌙', '🦊', '🚀', '⛰️'].map((v, i) => (
            <Button
              key={v}
              type="button"
              aria-pressed={v === avatar}
              aria-label={['姓名縮寫', '葉子', '海浪', '月亮', '狐狸', '火箭', '山峰'][i]}
              variant={v === avatar ? 'default' : 'outline'}
              className="min-h-11 min-w-11 px-2"
              onClick={() => setAvatar(v)}
            >
              {v || '縮寫'}
            </Button>
          ))}
        </fieldset>
        <Label className="grid gap-2">
          顯示名稱
          <Input name="displayName" defaultValue={profile?.displayName} maxLength={60} />
        </Label>
        <Label className="grid gap-2">
          個人簡介
          <Textarea name="bio" defaultValue={profile?.bio} maxLength={160} />
        </Label>
        <fieldset className="grid gap-3 border-t pt-3">
          <legend className="pr-2 font-medium">公開資訊</legend>
          {(
            [
              ['company', '公司'],
              ['location', '所在地'],
              ['website', '網站'],
            ] as const
          ).map(([key, label]) => (
            <Label key={key} className="grid gap-2">
              {label}
              <Input
                name={key}
                defaultValue={profile?.[key]}
                type={key === 'website' ? 'url' : 'text'}
                placeholder={key === 'website' ? 'https://example.com' : undefined}
                pattern={key === 'website' ? 'https://.+' : undefined}
                maxLength={key === 'website' ? 200 : 80}
              />
            </Label>
          ))}
        </fieldset>
        <Button type="submit" className="min-h-11">
          {busy ? '儲存中…' : '儲存公開資料'}
        </Button>
      </fieldset>
      {note && (
        <p role="status" className="text-sm">
          {note}
        </p>
      )}
    </form>
  )
}
