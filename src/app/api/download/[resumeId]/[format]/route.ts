import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import { storage } from '@/lib/storage'
import { SignJWT } from 'jose'

const SECRET_KEY = new TextEncoder().encode(process.env.SESSION_SECRET || 'fallback-secret-key')

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ resumeId: string; format: string }> }
) {
  try {
    // Check session
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { resumeId, format } = await params

    // Validate format
    if (!['pdf', 'txt'].includes(format)) {
      return NextResponse.json(
        { error: 'Invalid format. Must be pdf or txt' },
        { status: 400 }
      )
    }

    // Get resume and verify it's ready
    const resume = await prisma.resume.findUnique({
      where: { 
        id: resumeId,
        sessionId: session.sessionId
      },
      include: {
        session: {
          include: {
            payments: {
              where: { status: 'PAID' },
              orderBy: { createdAt: 'desc' },
              take: 1
            }
          }
        }
      }
    })

    if (!resume) {
      return NextResponse.json({ error: 'Resume not found' }, { status: 404 })
    }

    // Check if payment exists
    if (!resume.session.payments || resume.session.payments.length === 0) {
      return NextResponse.json(
        { error: 'Payment required to download resume' },
        { status: 402 }
      )
    }

    // Check if resume is ready
    if (!resume.ready) {
      return NextResponse.json(
        { error: 'Resume is still being processed' },
        { status: 202 }
      )
    }

    // Get the appropriate file key
    const fileKey = format === 'pdf' ? resume.finalPdfKey : resume.finalTxtKey

    if (!fileKey) {
      return NextResponse.json(
        { error: 'File not found' },
        { status: 404 }
      )
    }

    // Generate signed download URL with short expiration
    const signedUrl = await storage.getSignedDownloadUrl(fileKey, 900) // 15 minutes

    // Create a signed token for additional security (optional)
    const downloadToken = await new SignJWT({ resumeId, format, sessionId: session.sessionId })
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime('15m')
      .sign(SECRET_KEY)

    // For local storage, we need to serve the file directly
    if (signedUrl.startsWith('/api/storage/')) {
      return NextResponse.redirect(new URL(signedUrl, request.url))
    }

    // For S3, return the signed URL
    return NextResponse.json({
      downloadUrl: signedUrl,
      expiresIn: 900,
      downloadToken
    })
  } catch (error) {
    console.error('Download error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}