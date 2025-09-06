import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getOrCreateSession } from '@/lib/session'
import { storage } from '@/lib/storage'

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB
const ALLOWED_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword'
]

export async function POST(request: NextRequest) {
  try {
    // Get or create session
    const { sessionId, token } = await getOrCreateSession()

    const formData = await request.formData()
    const file = formData.get('file') as File
    const linkedinUrl = formData.get('linkedinUrl') as string

    // Validate input - either file or LinkedIn URL
    if (!file && !linkedinUrl) {
      return NextResponse.json(
        { error: 'Either file or LinkedIn URL is required' },
        { status: 400 }
      )
    }

    let uploadData: any = {
      sessionId,
      status: 'RECEIVED'
    }

    if (file) {
      // Validate file
      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: 'File size exceeds 10MB limit' },
          { status: 400 }
        )
      }

      if (!ALLOWED_TYPES.includes(file.type)) {
        return NextResponse.json(
          { error: 'Invalid file type. Only PDF and DOCX files are allowed.' },
          { status: 400 }
        )
      }

      // Upload file to storage
      const buffer = Buffer.from(await file.arrayBuffer())
      const storedFile = await storage.uploadFile(buffer, file.name, file.type)

      uploadData = {
        ...uploadData,
        type: file.type === 'application/pdf' ? 'PDF' : 'DOCX',
        storageKey: storedFile.key
      }
    } else if (linkedinUrl) {
      // Validate LinkedIn URL format
      const linkedinUrlRegex = /^https?:\/\/(www\.)?linkedin\.com\/(in|pub)\/[a-zA-Z0-9-]+\/?$/
      if (!linkedinUrlRegex.test(linkedinUrl)) {
        return NextResponse.json(
          { error: 'Invalid LinkedIn URL format' },
          { status: 400 }
        )
      }

      uploadData = {
        ...uploadData,
        type: 'LINKEDIN',
        sourceUrl: linkedinUrl,
        storageKey: `linkedin-${Date.now()}-${sessionId}`
      }
    }

    // Create upload record
    const upload = await prisma.upload.create({
      data: uploadData
    })

    const response = NextResponse.json({ uploadId: upload.id })

    // Set session cookie if new session was created
    if (token) {
      response.cookies.set('rb_session', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 // 24 hours
      })
    }

    return response
  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}