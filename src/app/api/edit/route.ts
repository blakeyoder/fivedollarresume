import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { ResumeJSON, RESUME_JSON_SCHEMA } from '@/types/resume'
import { validate } from 'jsonschema'
import { applyPatch, Operation } from 'fast-json-patch'

export async function POST(request: NextRequest) {
  try {
    // Check session
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { resumeId, patch, fullReplace } = body

    if (!resumeId) {
      return NextResponse.json(
        { error: 'Resume ID is required' },
        { status: 400 }
      )
    }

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

    let currentResumeJson: ResumeJSON = JSON.parse(resume.json)
    let updatedResumeJson: ResumeJSON

    if (fullReplace && patch) {
      // Full replacement of specific section
      updatedResumeJson = { ...currentResumeJson, ...patch }
    } else if (patch && Array.isArray(patch)) {
      // JSON Patch operations
      try {
        const patchResult = applyPatch(currentResumeJson, patch as Operation[])
        updatedResumeJson = patchResult.newDocument
      } catch (error) {
        return NextResponse.json(
          { error: 'Invalid patch operations' },
          { status: 400 }
        )
      }
    } else if (patch) {
      // Simple merge patch
      updatedResumeJson = mergeResumeData(currentResumeJson, patch)
    } else {
      return NextResponse.json(
        { error: 'Patch data is required' },
        { status: 400 }
      )
    }

    // Validate the updated resume
    const validation = validate(updatedResumeJson, RESUME_JSON_SCHEMA)
    if (!validation.valid) {
      return NextResponse.json(
        { 
          error: 'Invalid resume data', 
          details: validation.errors.map(e => e.message) 
        },
        { status: 400 }
      )
    }

    // Update resume in database
    const updatedResume = await prisma.resume.update({
      where: { id: resumeId },
      data: {
        json: JSON.stringify(updatedResumeJson),
        editPatch: JSON.stringify(patch),
        updatedAt: new Date()
      }
    })

    return NextResponse.json({
      resumeJson: updatedResumeJson
    })
  } catch (error) {
    console.error('Edit API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

function mergeResumeData(current: ResumeJSON, patch: any): ResumeJSON {
  const updated = { ...current }

  // Handle basics section
  if (patch.basics) {
    updated.basics = { ...updated.basics, ...patch.basics }
  }

  // Handle summary
  if (patch.summary !== undefined) {
    updated.summary = patch.summary
  }

  // Handle skills
  if (patch.skills !== undefined) {
    updated.skills = Array.isArray(patch.skills) ? patch.skills : []
  }

  // Handle work experience
  if (patch.work !== undefined) {
    if (Array.isArray(patch.work)) {
      updated.work = patch.work.map((job: any) => ({
        company: job.company || 'Unknown Company',
        position: job.position || 'Unknown Position',
        start: job.start,
        end: job.end === '' ? null : job.end,
        location: job.location,
        bullets: Array.isArray(job.bullets) 
          ? job.bullets.slice(0, 7).map((bullet: string) => bullet.substring(0, 220))
          : []
      }))
    }
  }

  // Handle education
  if (patch.education !== undefined) {
    updated.education = Array.isArray(patch.education) ? patch.education : []
  }

  // Handle certifications
  if (patch.certifications !== undefined) {
    updated.certifications = Array.isArray(patch.certifications) ? patch.certifications : []
  }

  return updated
}