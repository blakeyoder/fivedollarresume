import OpenAI from 'openai'
import { ResumeJSON, RESUME_JSON_SCHEMA } from '@/types/resume'
import { validate } from 'jsonschema'

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
})

const PARSER_SYSTEM_PROMPT = `You transform a user resume or LinkedIn profile into a strict JSON that matches the provided JSON Schema. Be conservative: do not invent facts. Normalize dates to YYYY-MM format. Limit bullets to action-oriented, quantified statements when evidence exists.

Key rules:
1. Only include information that is explicitly stated in the input
2. Use YYYY-MM format for all dates (e.g., "2023-03" not "March 2023")
3. For current positions, use null for the end date
4. Keep bullets concise and action-oriented (max 220 characters each)
5. Extract maximum 7 bullets per job
6. Do not hallucinate or add information not present in the source`

const BULLET_POLISHER_SYSTEM_PROMPT = `Rewrite bullets for clarity and impact using strong verbs, numerals, and outcomes. No hallucinations. Keep each bullet ≤ 220 characters.

Rules:
1. Start with strong action verbs
2. Include specific numbers/metrics when available
3. Focus on outcomes and achievements
4. Keep under 220 characters
5. Do not add information not present in the original`

export async function parseResumeWithLLM(extractedText: string): Promise<ResumeJSON> {
  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      temperature: 0.1,
      max_tokens: 1500,
      messages: [
        {
          role: 'system',
          content: PARSER_SYSTEM_PROMPT
        },
        {
          role: 'user',
          content: `SCHEMA:
${JSON.stringify(RESUME_JSON_SCHEMA, null, 2)}

INPUT_FORMAT: plain text extracted from PDF/DOCX or LinkedIn.

TEXT:
${extractedText}

TASK: Produce only valid JSON per SCHEMA. No commentary.`
        }
      ]
    })

    const responseText = completion.choices[0]?.message?.content?.trim()
    if (!responseText) {
      throw new Error('Empty response from LLM')
    }

    // Try to parse JSON
    let resumeData: ResumeJSON
    try {
      resumeData = JSON.parse(responseText)
    } catch (parseError) {
      // Try to repair JSON if it's malformed
      const repairedJson = await repairMalformedJSON(responseText)
      resumeData = JSON.parse(repairedJson)
    }

    // Validate against schema
    const validation = validate(resumeData, RESUME_JSON_SCHEMA)
    if (!validation.valid) {
      console.warn('Schema validation failed:', validation.errors)
      // Try to auto-fix common validation issues
      resumeData = autoFixValidationIssues(resumeData)
    }

    return resumeData
  } catch (error) {
    console.error('LLM parsing failed:', error)
    throw new Error(`Failed to parse resume: ${error}`)
  }
}

export async function polishBullets(bullets: string[]): Promise<string[]> {
  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      temperature: 0.2,
      max_tokens: 600,
      messages: [
        {
          role: 'system',
          content: BULLET_POLISHER_SYSTEM_PROMPT
        },
        {
          role: 'user',
          content: `Rewrite these bullets and return an array of strings only:
${JSON.stringify(bullets, null, 2)}`
        }
      ]
    })

    const responseText = completion.choices[0]?.message?.content?.trim()
    if (!responseText) {
      return bullets // Return original if polishing fails
    }

    const polishedBullets = JSON.parse(responseText)
    
    // Validate that we got an array of strings
    if (Array.isArray(polishedBullets) && polishedBullets.every(b => typeof b === 'string')) {
      return polishedBullets.map(bullet => bullet.substring(0, 220)) // Ensure max length
    }

    return bullets // Return original if validation fails
  } catch (error) {
    console.error('Bullet polishing failed:', error)
    return bullets // Return original bullets on error
  }
}

async function repairMalformedJSON(jsonString: string): Promise<string> {
  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      temperature: 0,
      max_tokens: 800,
      messages: [
        {
          role: 'system',
          content: 'Fix malformed JSON. Return only valid JSON, no commentary.'
        },
        {
          role: 'user',
          content: `Fix this JSON:\n${jsonString}`
        }
      ]
    })

    return completion.choices[0]?.message?.content?.trim() || jsonString
  } catch (error) {
    return jsonString // Return original if repair fails
  }
}

function autoFixValidationIssues(data: any): ResumeJSON {
  // Ensure required fields exist
  if (!data.basics) {
    data.basics = { name: 'Unknown' }
  }
  if (!data.basics.name) {
    data.basics.name = 'Unknown'
  }
  if (!data.work) {
    data.work = []
  }

  // Fix work experience validation issues
  data.work = data.work.map((job: any) => {
    if (!job.company) job.company = 'Unknown Company'
    if (!job.position) job.position = 'Unknown Position'
    
    // Ensure bullets array exists and is properly limited
    if (job.bullets && Array.isArray(job.bullets)) {
      job.bullets = job.bullets
        .slice(0, 7) // Max 7 bullets
        .map((bullet: string) => bullet.substring(0, 220)) // Max 220 chars
    }

    return job
  })

  return data as ResumeJSON
}