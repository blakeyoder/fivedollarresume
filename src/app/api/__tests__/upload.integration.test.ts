/**
 * Integration tests for the upload API endpoint
 * These tests verify the complete flow from HTTP request to database storage
 */

import { POST } from '../upload/route'
import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'

// Mock dependencies
jest.mock('@/lib/prisma', () => ({
  prisma: {
    session: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    upload: {
      create: jest.fn(),
    }
  }
}))

jest.mock('@/lib/session', () => ({
  getOrCreateSession: jest.fn()
}))

jest.mock('@/lib/storage', () => ({
  storage: {
    uploadFile: jest.fn()
  }
}))

describe('/api/upload Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('File Upload Flow', () => {
    it('should successfully upload a valid PDF and create database records', async () => {
      // Mock session creation
      const { getOrCreateSession } = require('@/lib/session')
      getOrCreateSession.mockResolvedValue({
        sessionId: 'session-123',
        token: 'jwt-token-123'
      })

      // Mock storage upload
      const { storage } = require('@/lib/storage')
      storage.uploadFile.mockResolvedValue({
        key: 'uploads/test-file.pdf'
      })

      // Mock database operations
      const mockPrisma = prisma as jest.Mocked<typeof prisma>
      mockPrisma.upload.create.mockResolvedValue({
        id: 'upload-123',
        sessionId: 'session-123',
        type: 'PDF',
        storageKey: 'uploads/test-file.pdf',
        status: 'RECEIVED',
        createdAt: new Date(),
        sourceUrl: null,
        error: null
      } as any)

      // Create test PDF file
      const pdfContent = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj')
      const file = new File([pdfContent], 'test-resume.pdf', { type: 'application/pdf' })
      
      const formData = new FormData()
      formData.append('file', file)

      const request = new NextRequest('http://localhost:3000/api/upload', {
        method: 'POST',
        body: formData,
      })

      const response = await POST(request)
      const responseData = await response.json()

      // Verify response
      expect(response.status).toBe(200)
      expect(responseData.uploadId).toBe('upload-123')

      // Verify storage was called correctly
      expect(storage.uploadFile).toHaveBeenCalledWith(
        expect.any(Buffer),
        'test-resume.pdf',
        'application/pdf'
      )

      // Verify database record was created
      expect(mockPrisma.upload.create).toHaveBeenCalledWith({
        data: {
          sessionId: 'session-123',
          status: 'RECEIVED',
          type: 'PDF',
          storageKey: 'uploads/test-file.pdf'
        }
      })
    })

    it('should reject files that exceed size limit', async () => {
      const { getOrCreateSession } = require('@/lib/session')
      getOrCreateSession.mockResolvedValue({
        sessionId: 'session-123',
        token: 'jwt-token-123'
      })

      // Create file larger than 10MB
      const largeContent = Buffer.alloc(11 * 1024 * 1024) // 11MB
      const file = new File([largeContent], 'large-resume.pdf', { type: 'application/pdf' })
      
      const formData = new FormData()
      formData.append('file', file)

      const request = new NextRequest('http://localhost:3000/api/upload', {
        method: 'POST',
        body: formData,
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(400)
      expect(responseData.error).toContain('10MB limit')
    })

    it('should reject invalid file types', async () => {
      const { getOrCreateSession } = require('@/lib/session')
      getOrCreateSession.mockResolvedValue({
        sessionId: 'session-123',
        token: 'jwt-token-123'
      })

      // Create invalid file type
      const file = new File(['content'], 'resume.txt', { type: 'text/plain' })
      
      const formData = new FormData()
      formData.append('file', file)

      const request = new NextRequest('http://localhost:3000/api/upload', {
        method: 'POST',
        body: formData,
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(400)
      expect(responseData.error).toContain('Invalid file type')
    })
  })

  describe('LinkedIn URL Flow', () => {
    it('should successfully process valid LinkedIn URL', async () => {
      const { getOrCreateSession } = require('@/lib/session')
      getOrCreateSession.mockResolvedValue({
        sessionId: 'session-456',
        token: 'jwt-token-456'
      })

      const mockPrisma = prisma as jest.Mocked<typeof prisma>
      mockPrisma.upload.create.mockResolvedValue({
        id: 'upload-456',
        sessionId: 'session-456',
        type: 'LINKEDIN',
        sourceUrl: 'https://linkedin.com/in/johndoe',
        storageKey: expect.stringContaining('linkedin-'),
        status: 'RECEIVED',
        createdAt: new Date(),
        error: null
      } as any)

      const formData = new FormData()
      formData.append('linkedinUrl', 'https://linkedin.com/in/johndoe')

      const request = new NextRequest('http://localhost:3000/api/upload', {
        method: 'POST',
        body: formData,
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(200)
      expect(responseData.uploadId).toBe('upload-456')

      expect(mockPrisma.upload.create).toHaveBeenCalledWith({
        data: {
          sessionId: 'session-456',
          status: 'RECEIVED',
          type: 'LINKEDIN',
          sourceUrl: 'https://linkedin.com/in/johndoe',
          storageKey: expect.stringContaining('linkedin-')
        }
      })
    })

    it('should reject invalid LinkedIn URLs', async () => {
      const { getOrCreateSession } = require('@/lib/session')
      getOrCreateSession.mockResolvedValue({
        sessionId: 'session-789',
        token: 'jwt-token-789'
      })

      const invalidUrls = [
        'https://facebook.com/johndoe',
        'not-a-url',
        'https://linkedin.com', // Missing profile path
        'https://linkedin.com/company/test' // Company page, not profile
      ]

      for (const url of invalidUrls) {
        const formData = new FormData()
        formData.append('linkedinUrl', url)

        const request = new NextRequest('http://localhost:3000/api/upload', {
          method: 'POST',
          body: formData,
        })

        const response = await POST(request)
        const responseData = await response.json()

        expect(response.status).toBe(400)
        expect(responseData.error).toContain('Invalid LinkedIn URL')
      }
    })
  })

  describe('Error Handling', () => {
    it('should handle database errors gracefully', async () => {
      const { getOrCreateSession } = require('@/lib/session')
      getOrCreateSession.mockResolvedValue({
        sessionId: 'session-error',
        token: 'jwt-token-error'
      })

      const { storage } = require('@/lib/storage')
      storage.uploadFile.mockResolvedValue({
        key: 'uploads/test-file.pdf'
      })

      // Mock database error
      const mockPrisma = prisma as jest.Mocked<typeof prisma>
      mockPrisma.upload.create.mockRejectedValue(new Error('Database connection failed'))

      const pdfContent = Buffer.from('%PDF-1.4\ntest')
      const file = new File([pdfContent], 'test.pdf', { type: 'application/pdf' })
      
      const formData = new FormData()
      formData.append('file', file)

      const request = new NextRequest('http://localhost:3000/api/upload', {
        method: 'POST',
        body: formData,
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(500)
      expect(responseData.error).toBe('Internal server error')
    })

    it('should handle storage errors gracefully', async () => {
      const { getOrCreateSession } = require('@/lib/session')
      getOrCreateSession.mockResolvedValue({
        sessionId: 'session-storage-error',
        token: 'jwt-token-storage-error'
      })

      // Mock storage error
      const { storage } = require('@/lib/storage')
      storage.uploadFile.mockRejectedValue(new Error('Storage service unavailable'))

      const pdfContent = Buffer.from('%PDF-1.4\ntest')
      const file = new File([pdfContent], 'test.pdf', { type: 'application/pdf' })
      
      const formData = new FormData()
      formData.append('file', file)

      const request = new NextRequest('http://localhost:3000/api/upload', {
        method: 'POST',
        body: formData,
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(500)
      expect(responseData.error).toBe('Internal server error')
    })

    it('should require either file or LinkedIn URL', async () => {
      const { getOrCreateSession } = require('@/lib/session')
      getOrCreateSession.mockResolvedValue({
        sessionId: 'session-empty',
        token: 'jwt-token-empty'
      })

      const formData = new FormData()
      // Don't append anything

      const request = new NextRequest('http://localhost:3000/api/upload', {
        method: 'POST',
        body: formData,
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(400)
      expect(responseData.error).toContain('Either file or LinkedIn URL is required')
    })
  })
})