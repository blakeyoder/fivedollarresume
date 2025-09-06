import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { generatePreviewPdf } from '@/lib/pdf-generator'
import { ResumeJSON } from '@/types/resume'
import { storage } from '@/lib/storage'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ resumeId: string }> }
) {
  try {
    // Check session
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { resumeId } = await params

    // Get resume record
    const resume = await prisma.resume.findUnique({
      where: { 
        id: resumeId,
        sessionId: session.sessionId
      }
    })

    if (!resume) {
      return NextResponse.json(
        { error: 'Resume not found' },
        { status: 404 }
      )
    }

    let pdfBuffer: Buffer

    // Check if preview already exists and is recent
    if (resume.previewKey) {
      try {
        const previewUrl = await storage.getSignedDownloadUrl(resume.previewKey, 300) // 5 min expiry
        
        // For local storage, we need to fetch the file directly
        if (previewUrl.startsWith('/api/storage/')) {
          // Local file - read directly
          const response = await fetch(`http://localhost:3000${previewUrl}`, {
            headers: {
              'Cookie': request.headers.get('cookie') || ''
            }
          })
          
          if (response.ok) {
            pdfBuffer = Buffer.from(await response.arrayBuffer())
          } else {
            throw new Error('Preview not found')
          }
        } else {
          // S3 file - fetch from signed URL
          const response = await fetch(previewUrl)
          if (response.ok) {
            pdfBuffer = Buffer.from(await response.arrayBuffer())
          } else {
            throw new Error('Preview not found')
          }
        }
      } catch (error) {
        // Generate new preview if existing one fails
        console.log('Existing preview failed, generating new one:', error)
        pdfBuffer = await generateNewPreview(resume, session.sessionId)
      }
    } else {
      // Generate new preview
      pdfBuffer = await generateNewPreview(resume, session.sessionId)
    }

    // Return PDF with security headers
    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="resume-preview.pdf"',
        'Cache-Control': 'private, max-age=60',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Content-Security-Policy': "frame-ancestors 'none'",
        // Prevent text selection/copying (advisory)
        'X-Robots-Tag': 'noindex, nofollow, nosnippet, noarchive'
      }
    })
  } catch (error) {
    console.error('Preview generation error:', error)
    return NextResponse.json(
      { error: 'Failed to generate preview' },
      { status: 500 }
    )
  }
}

async function generateNewPreview(resume: any, sessionId: string): Promise<Buffer> {
  const resumeData: ResumeJSON = JSON.parse(resume.json)
  
  const { buffer, storageKey } = await generatePreviewPdf(resumeData, sessionId)
  
  // Update resume record with preview key
  if (storageKey) {
    await prisma.resume.update({
      where: { id: resume.id },
      data: { previewKey: storageKey }
    })
  }
  
  return buffer
}