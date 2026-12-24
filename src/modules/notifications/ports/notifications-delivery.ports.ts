export type NotificationChannelPushPort = {
  line: (subject: string, text: string, eventId: string, url?: string) => Promise<void>
  telegram: (subject: string, text: string, url?: string) => Promise<void>
}
