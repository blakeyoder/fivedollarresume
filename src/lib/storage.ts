import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import fs from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'

export interface StorageConfig {
  accessKeyId?: string
  secretAccessKey?: string
  region?: string
  endpoint?: string
  bucket: string
}

export interface StoredFile {
  key: string
  url?: string
}

export class Storage {
  private s3Client?: S3Client
  private config: StorageConfig
  private useLocal: boolean

  constructor() {
    this.config = {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      region: process.env.AWS_REGION || 'us-east-1',
      endpoint: process.env.AWS_ENDPOINT_URL,
      bucket: process.env.AWS_BUCKET_NAME || 'resume-builder-local'
    }

    // Use local storage if S3 credentials are not provided
    this.useLocal = !this.config.accessKeyId || !this.config.secretAccessKey

    if (!this.useLocal) {
      this.s3Client = new S3Client({
        region: this.config.region,
        credentials: {
          accessKeyId: this.config.accessKeyId!,
          secretAccessKey: this.config.secretAccessKey!
        },
        ...(this.config.endpoint && { endpoint: this.config.endpoint })
      })
    }
  }

  async uploadFile(buffer: Buffer, originalName: string, contentType: string): Promise<StoredFile> {
    const key = this.generateKey(originalName)

    if (this.useLocal) {
      return this.uploadFileLocal(buffer, key)
    } else {
      return this.uploadFileS3(buffer, key, contentType)
    }
  }

  async getSignedDownloadUrl(key: string, expiresIn: number = 900): Promise<string> {
    if (this.useLocal) {
      return this.getLocalFileUrl(key)
    } else {
      return this.getS3SignedUrl(key, expiresIn)
    }
  }

  async deleteFile(key: string): Promise<void> {
    if (this.useLocal) {
      return this.deleteLocalFile(key)
    } else {
      return this.deleteS3File(key)
    }
  }

  private generateKey(originalName: string): string {
    const ext = path.extname(originalName)
    const uuid = uuidv4()
    const timestamp = Date.now()
    return `uploads/${timestamp}-${uuid}${ext}`
  }

  private async uploadFileLocal(buffer: Buffer, key: string): Promise<StoredFile> {
    const localDir = path.join(process.cwd(), 'storage')
    const filePath = path.join(localDir, key)
    const dirPath = path.dirname(filePath)

    // Ensure directory exists
    await fs.promises.mkdir(dirPath, { recursive: true })
    
    // Write file
    await fs.promises.writeFile(filePath, buffer)

    return { key }
  }

  private async uploadFileS3(buffer: Buffer, key: string, contentType: string): Promise<StoredFile> {
    const command = new PutObjectCommand({
      Bucket: this.config.bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType
    })

    await this.s3Client!.send(command)
    return { key }
  }

  private getLocalFileUrl(key: string): string {
    return `/api/storage/${encodeURIComponent(key)}`
  }

  private async getS3SignedUrl(key: string, expiresIn: number): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.config.bucket,
      Key: key
    })

    return getSignedUrl(this.s3Client!, command, { expiresIn })
  }

  private async deleteLocalFile(key: string): Promise<void> {
    const filePath = path.join(process.cwd(), 'storage', key)
    try {
      await fs.promises.unlink(filePath)
    } catch (error: any) {
      if (error.code !== 'ENOENT') {
        throw error
      }
    }
  }

  private async deleteS3File(key: string): Promise<void> {
    const command = new DeleteObjectCommand({
      Bucket: this.config.bucket,
      Key: key
    })

    await this.s3Client!.send(command)
  }
}

export const storage = new Storage()