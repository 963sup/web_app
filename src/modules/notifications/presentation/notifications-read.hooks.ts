import { useEffect, useRef, useState } from 'react'

export function useReadReceipt(
  read: { id: string; event: string } | undefined,
  send: (request: {
    op: 'notification'
    action: 'markRead'
    id: string
    expectedEvent: string
  }) => Promise<unknown>,
  invalidate: (prefix: string) => void,
) {
  const sent = useRef('')
  const [readError, setReadError] = useState(false)
  useEffect(() => {
    if (!read?.event || !read.id || sent.current === read.event) return
    sent.current = read.event
    setReadError(false)
    void send({
      op: 'notification',
      action: 'markRead',
      id: read.id,
      expectedEvent: read.event,
    })
      .catch(() => setReadError(true))
      .finally(() => {
        invalidate('inbox')
        invalidate('home')
      })
  }, [read, send, invalidate])

  return readError
}
