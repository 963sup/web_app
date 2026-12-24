import type { StorageService } from './admin.server'
import type { BlobStore } from '../../platform/storage/blob.port'

export function blobStore(storage: StorageService, bucketName?: string): BlobStore {
  const bucket = bucketName ? storage.bucket(bucketName) : storage.bucket()
  return {
    async exists(key) {
      const [found] = await bucket.file(key).exists()
      return found
    },
    async issueUpload(descriptor, expiresAtMs) {
      const [uploadUrl] = await bucket.file(descriptor.key).getSignedUrl({
        version: 'v4',
        action: 'write',
        expires: expiresAtMs,
        contentType: descriptor.contentType,
        extensionHeaders: {
          'x-goog-content-sha256': descriptor.sha256,
        },
      })
      return Object.freeze({
        key: descriptor.key,
        uploadUrl,
        expiresAtMs,
        maxBytes: descriptor.sizeBytes,
        contentType: descriptor.contentType,
        sha256: descriptor.sha256,
      })
    },
    async issueDownload(key, expiresAtMs) {
      const [downloadUrl] = await bucket.file(key).getSignedUrl({
        version: 'v4',
        action: 'read',
        expires: expiresAtMs,
      })
      return Object.freeze({
        key,
        downloadUrl,
        expiresAtMs,
      })
    },
    async remove(key) {
      await bucket.file(key).delete({ ignoreNotFound: true })
    },
  }
}
