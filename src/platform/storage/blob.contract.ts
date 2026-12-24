export type BlobDescriptor = Readonly<{
  key: string
  contentType: string
  sizeBytes: number
  sha256: string
}>

export type BlobUploadGrant = Readonly<{
  key: string
  uploadUrl: string
  expiresAtMs: number
  maxBytes: number
  contentType: string
  sha256: string
}>

export type BlobDownloadGrant = Readonly<{
  key: string
  downloadUrl: string
  expiresAtMs: number
}>

export type BlobStore = {
  exists: (key: string) => Promise<boolean>
  issueUpload: (descriptor: BlobDescriptor, expiresAtMs: number) => Promise<BlobUploadGrant>
  issueDownload: (key: string, expiresAtMs: number) => Promise<BlobDownloadGrant>
  remove: (key: string) => Promise<void>
}
