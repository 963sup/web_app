export type DiscussionDetailView = {
  discussion: {
    id: string
    number: number
    category: 'general' | 'qna' | 'ideas' | 'announcements'
    title: string
    body: string
    author: string
    authorLabel: string
    locked: boolean
    answerCommentId: string | null
    createdAt: number
  }
  comments: Array<{
    answerAction: { commentId: string | null } | null
    id: string
    author: string
    authorLabel: string
    body: string
    createdAt: number
  }>
  canModerate: boolean
  nextLocked: boolean | null
  canEdit: boolean
  canComment: boolean
}
export type DiscussionListView = {
  canCreate: boolean
  repositoryId: string
  canModerate: boolean
  items: Array<{
    id: string
    number: number
    category: 'general' | 'qna' | 'ideas' | 'announcements'
    title: string
    authorLabel: string
    locked: boolean
    answered: boolean
    createdAt: number
  }>
}
