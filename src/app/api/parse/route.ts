import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { storage } from '@/lib/storage'
import { extractTextFromPDF, extractTextFromDOCX, extractLinkedInProfile, ExtractedContent } from '@/lib/extractors'
import { parseResumeWithLLM } from '@/lib/llm-parser'
import fs from 'fs'
import path from 'path'

export async function POST(request: NextRequest) {
  try {
    // Check session
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { uploadId } = await request.json()

    if (!uploadId) {
      return NextResponse.json(
        { error: 'Upload ID is required' },
        { status: 400 }
      )
    }

    // Get upload record
    const upload = await prisma.upload.findUnique({
      where: { 
        id: uploadId,
        sessionId: session.sessionId
      }
    })

    if (!upload) {
      return NextResponse.json(
        { error: 'Upload not found' },
        { status: 404 }
      )
    }

    if (upload.status === 'PARSED') {
      // Already parsed, return existing resume
      const existingResume = await prisma.resume.findUnique({
        where: { uploadId: upload.id }
      })

      if (existingResume) {
        return NextResponse.json({
          resumeId: existingResume.id,
          resumeJson: JSON.parse(existingResume.json)
        })
      }
    }

    // Update status to indicate parsing started
    await prisma.upload.update({
      where: { id: uploadId },
      data: { status: 'RECEIVED' }
    })

    let extractedContent: ExtractedContent

    try {
      // Extract text based on upload type
      switch (upload.type) {
        case 'PDF':
          extractedContent = await extractPDFContent(upload.storageKey)
          break
        case 'DOCX':
          extractedContent = await extractDOCXContent(upload.storageKey)
          break
        case 'LINKEDIN':
          if (!upload.sourceUrl) {
            throw new Error('LinkedIn URL is missing')
          }
          extractedContent = await extractLinkedInProfile(upload.sourceUrl)
          break
        default:
          throw new Error(`Unsupported upload type: ${upload.type}`)
      }

      // Parse with LLM
      const resumeJson = await parseResumeWithLLM(extractedContent.text)

      // Create resume record
      const resume = await prisma.resume.create({
        data: {
          sessionId: session.sessionId,
          uploadId: upload.id,
          json: JSON.stringify(resumeJson),
          templateId: 'default'
        }
      })

      // Update upload status
      await prisma.upload.update({
        where: { id: uploadId },
        data: { status: 'PARSED' }
      })

      return NextResponse.json({
        resumeId: resume.id,
        resumeJson
      })
    } catch (error) {
      console.error('Parsing error:', error)

      // Update upload with error
      await prisma.upload.update({
        where: { id: uploadId },
        data: {
          status: 'FAILED',
          error: error instanceof Error ? error.message : 'Unknown error'
        }
      })

      return NextResponse.json(
        { error: 'Failed to parse document. Please check the file format and try again.' },
        { status: 422 }
      )
    }
  } catch (error) {
    console.error('Parse API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

async function extractPDFContent(storageKey: string): Promise<ExtractedContent> {
  const fileBuffer = await getFileBuffer(storageKey)
  return extractTextFromPDF(fileBuffer)
}

async function extractDOCXContent(storageKey: string): Promise<ExtractedContent> {
  const fileBuffer = await getFileBuffer(storageKey)
  return extractTextFromDOCX(fileBuffer)
}

async function getFileBuffer(storageKey: string): Promise<Buffer> {
  // Check if using local storage
  if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
    // Local storage
    const filePath = path.join(process.cwd(), 'storage', storageKey)
    return fs.promises.readFile(filePath)
  } else {
    // S3 storage - would need to implement S3 file retrieval
    throw new Error('S3 file retrieval not implemented yet')
  }
}