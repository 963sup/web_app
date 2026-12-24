import type { RequestContext } from '../request/context.contract'
import type { BlobDescriptor, BlobDownloadGrant, BlobStore, BlobUploadGrant } from './blob.contract'

const namespacePattern = /^[a-z][a-z0-9-]{1,31}$/
const ownerPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/
const uuidV4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const sha256Pattern = /^[a-f0-9]{64}$/

const defaultMaxBytes = 25 * 1024 * 1024
const defaultGrantTtlMs = 5 * 60 * 1000
const minGrantTtlMs = 1_000
const maxGrantTtlMs = 15 * 60 * 1000

const allowedMimeTypes = new Set([
  'application/pdf',
  'application/json',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/markdown',
  'text/csv',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
])

function requireAuthenticated(request: RequestContext) {
  if (!request.requestId.trim() || !request.principal?.userId.trim())
    throw new Error('Authentication required')
}

function validTime(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid timestamp')
  return value
}

function validGrantTtl(ttlMs: number) {
  if (!Number.isSafeInteger(ttlMs) || ttlMs < minGrantTtlMs || ttlMs > maxGrantTtlMs)
    throw new Error('Invalid blob grant TTL')
  return ttlMs
}

export function buildBlobKey(namespace: string, ownerId: string, blobId: string): string {
  if (!namespacePattern.test(namespace)) throw new Error('Invalid blob namespace')
  if (!ownerPattern.test(ownerId) || ownerId === '.' || ownerId === '..')
    throw new Error('Invalid blob owner')
  if (!uuidV4Pattern.test(blobId)) throw new Error('Invalid blob ID')
  return namespace + '/' + ownerId + '/' + blobId
}

export function assertValidBlobKey(key: string): string {
  const parts = key.split('/')
  if (parts.length !== 3) throw new Error('Invalid blob key')
  return buildBlobKey(parts[0], parts[1], parts[2])
}

export function validateBlobDescriptor(
  descriptor: BlobDescriptor,
  options?: Readonly<{ maxBytes?: number; allowedTypes?: ReadonlySet<string> }>,
): BlobDescriptor {
  const key = assertValidBlobKey(descriptor.key)
  const contentType = descriptor.contentType.trim().toLowerCase()
  const allowlist = options?.allowedTypes ?? allowedMimeTypes
  if (!allowlist.has(contentType)) throw new Error('Unsupported blob content type')
  const cap = options?.maxBytes ?? defaultMaxBytes
  if (!Number.isSafeInteger(cap) || cap < 1 || cap > defaultMaxBytes)
    throw new Error('Invalid blob size cap')
  if (
    !Number.isSafeInteger(descriptor.sizeBytes) ||
    descriptor.sizeBytes < 1 ||
    descriptor.sizeBytes > cap
  )
    throw new Error('Invalid blob size')
  if (!sha256Pattern.test(descriptor.sha256)) throw new Error('Invalid blob SHA-256')
  return Object.freeze({
    key,
    contentType,
    sizeBytes: descriptor.sizeBytes,
    sha256: descriptor.sha256,
  })
}

export async function requestUploadGrant(
  store: BlobStore,
  request: RequestContext,
  descriptor: BlobDescriptor,
  nowMs: number,
  options?: Readonly<{ maxBytes?: number; ttlMs?: number; allowedTypes?: ReadonlySet<string> }>,
): Promise<BlobUploadGrant> {
  requireAuthenticated(request)
  const now = validTime(nowMs)
  const ttlMs = validGrantTtl(options?.ttlMs ?? defaultGrantTtlMs)
  const clean = validateBlobDescriptor(descriptor, options)
  return store.issueUpload(clean, now + ttlMs)
}

export async function requestDownloadGrant(
  store: BlobStore,
  request: RequestContext,
  key: string,
  nowMs: number,
  ttlMs = defaultGrantTtlMs,
): Promise<BlobDownloadGrant> {
  requireAuthenticated(request)
  const now = validTime(nowMs)
  const validTtl = validGrantTtl(ttlMs)
  const cleanKey = assertValidBlobKey(key)
  return store.issueDownload(cleanKey, now + validTtl)
}
