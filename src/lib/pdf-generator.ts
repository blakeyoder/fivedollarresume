import puppeteer from 'puppeteer'
import sharp from 'sharp'
import { ResumeJSON } from '@/types/resume'
import { generateResumeHTML } from './template-engine'
import { storage } from './storage'

export interface PdfGenerationOptions {
  watermark?: boolean
  copyProtection?: boolean
}

export interface GeneratedPdf {
  buffer: Buffer
  storageKey?: string
}

export async function generatePreviewPdf(
  resumeData: ResumeJSON, 
  sessionId: string
): Promise<GeneratedPdf> {
  const html = generateResumeHTML(resumeData)
  
  // Add watermark to HTML
  const watermarkedHtml = addWatermarkToHtml(html)
  
  const pdfBuffer = await htmlToPdf(watermarkedHtml)
  
  // Store the watermarked preview
  const previewKey = `previews/${sessionId}-${Date.now()}.pdf`
  await storage.uploadFile(pdfBuffer, previewKey, 'application/pdf')
  
  return {
    buffer: pdfBuffer,
    storageKey: previewKey
  }
}

export async function generateFinalPdf(
  resumeData: ResumeJSON, 
  sessionId: string
): Promise<GeneratedPdf> {
  const html = generateResumeHTML(resumeData)
  const pdfBuffer = await htmlToPdf(html)
  
  // Apply copy protection (this is advisory only)
  const protectedPdfBuffer = await applyCopyProtection(pdfBuffer)
  
  // Store the final PDF
  const finalKey = `finals/${sessionId}-${Date.now()}.pdf`
  await storage.uploadFile(protectedPdfBuffer, finalKey, 'application/pdf')
  
  return {
    buffer: protectedPdfBuffer,
    storageKey: finalKey
  }
}

export async function generateTxtVersion(
  resumeData: ResumeJSON,
  sessionId: string
): Promise<GeneratedPdf> {
  const txtContent = resumeToPlainText(resumeData)
  const txtBuffer = Buffer.from(txtContent, 'utf-8')
  
  // Store the TXT version
  const txtKey = `finals/${sessionId}-${Date.now()}.txt`
  await storage.uploadFile(txtBuffer, txtKey, 'text/plain')
  
  return {
    buffer: txtBuffer,
    storageKey: txtKey
  }
}

async function htmlToPdf(html: string): Promise<Buffer> {
  const browser = await puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu'
    ]
  })

  try {
    const page = await browser.newPage()
    
    // Set content and wait for fonts to load
    await page.setContent(html, { waitUntil: 'networkidle0' })
    
    // Generate PDF with high quality settings
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '0.5in',
        right: '0.5in',
        bottom: '0.5in',
        left: '0.5in'
      },
      preferCSSPageSize: true
    })
    
    return Buffer.from(pdfBuffer)
  } finally {
    await browser.close()
  }
}

function addWatermarkToHtml(html: string): string {
  const watermarkDiv = '<div class="watermark">Preview • Not for distribution</div>'
  
  // Insert watermark div before closing body tag
  return html.replace('</body>', `${watermarkDiv}</body>`)
}

async function applyCopyProtection(pdfBuffer: Buffer): Promise<Buffer> {
  // For MVP, we'll return the original buffer since true PDF protection
  // requires external tools like qpdf which aren't easily available in Node.js
  // In production, you would:
  // 1. Save the buffer to a temporary file
  // 2. Use child_process to call qpdf with encryption options
  // 3. Read the protected file back
  // 4. Clean up temporary files
  
  // This is a placeholder - the PDF permissions are advisory only
  return pdfBuffer
}

function resumeToPlainText(resume: ResumeJSON): string {
  const { basics, summary, skills, work, education, certifications } = resume
  
  let text = ''
  
  // Header
  text += `${basics.name}\n`
  if (basics.headline) text += `${basics.headline}\n`
  text += '\n'
  
  // Contact info
  const contact = []
  if (basics.email) contact.push(basics.email)
  if (basics.phone) contact.push(basics.phone)
  if (basics.location) contact.push(basics.location)
  if (basics.links) contact.push(...basics.links)
  
  if (contact.length > 0) {
    text += contact.join(' | ') + '\n\n'
  }
  
  // Summary
  if (summary) {
    text += 'PROFESSIONAL SUMMARY\n'
    text += '===================\n'
    text += summary + '\n\n'
  }
  
  // Skills
  if (skills && skills.length > 0) {
    text += 'TECHNICAL SKILLS\n'
    text += '===============\n'
    text += skills.join(', ') + '\n\n'
  }
  
  // Work Experience
  if (work && work.length > 0) {
    text += 'PROFESSIONAL EXPERIENCE\n'
    text += '======================\n'
    
    work.forEach(job => {
      text += `${job.position} - ${job.company}\n`
      if (job.location) text += `${job.location}\n`
      text += `${job.start || 'Present'} - ${job.end || 'Present'}\n`
      
      if (job.bullets && job.bullets.length > 0) {
        job.bullets.forEach(bullet => {
          text += `• ${bullet}\n`
        })
      }
      text += '\n'
    })
  }
  
  // Education
  if (education && education.length > 0) {
    text += 'EDUCATION\n'
    text += '=========\n'
    
    education.forEach(edu => {
      text += `${edu.degree || ''} - ${edu.institution}\n`
      if (edu.start && edu.end) {
        text += `${edu.start} - ${edu.end}\n`
      }
      text += '\n'
    })
  }
  
  // Certifications
  if (certifications && certifications.length > 0) {
    text += 'CERTIFICATIONS\n'
    text += '=============\n'
    text += certifications.join('\n') + '\n'
  }
  
  return text.trim()
}