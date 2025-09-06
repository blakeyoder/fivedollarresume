import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import { generateFinalPdf, generateTxtVersion } from '@/lib/pdf-generator'
import { ResumeJSON } from '@/types/resume'

export async function POST(request: NextRequest) {
  try {
    // Check session
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { resumeId } = await request.json()

    if (!resumeId) {
      return NextResponse.json(
        { error: 'Resume ID is required' },
        { status: 400 }
      )
    }

    // Get resume and verify payment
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
        { error: 'Payment required to build final resume' },
        { status: 402 }
      )
    }

    // Check if already built
    if (resume.ready && resume.finalPdfKey && resume.finalTxtKey) {
      return NextResponse.json({
        pdfKey: resume.finalPdfKey,
        txtKey: resume.finalTxtKey
      })
    }

    const resumeData: ResumeJSON = JSON.parse(resume.json)

    // Generate final PDF and TXT versions
    const [pdfResult, txtResult] = await Promise.all([
      generateFinalPdf(resumeData, session.sessionId),
      generateTxtVersion(resumeData, session.sessionId)
    ])

    // Update resume record
    await prisma.resume.update({
      where: { id: resumeId },
      data: {
        finalPdfKey: pdfResult.storageKey,
        finalTxtKey: txtResult.storageKey,
        ready: true
      }
    })

    return NextResponse.json({
      pdfKey: pdfResult.storageKey,
      txtKey: txtResult.storageKey
    })
  } catch (error) {
    console.error('Build error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}