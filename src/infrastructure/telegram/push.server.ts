export async function pushTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
  deepLinkUrl?: string,
) {
  if (!botToken || !chatId) throw Error('Missing Telegram push configuration')
  const safeText = text.length > 3900 ? text.slice(0, 3897) + '...' : text
  const hasHttpsLink = Boolean(deepLinkUrl && deepLinkUrl.startsWith('https://'))
  const body: Record<string, unknown> = {
    chat_id: chatId,
    text: hasHttpsLink ? safeText : deepLinkUrl ? safeText + '\n' + deepLinkUrl : safeText,
    disable_web_page_preview: true,
  }
  if (hasHttpsLink && deepLinkUrl) {
    body.reply_markup = {
      inline_keyboard: [[{ text: '開啟詳情', url: deepLinkUrl }]],
    }
  }
  const response = await fetch('https://api.telegram.org/bot' + botToken + '/sendMessage', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw Error('Telegram push failed: ' + response.status)
}
