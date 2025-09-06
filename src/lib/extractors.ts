import pdfParse from 'pdf-parse'
import mammoth from 'mammoth'
import { JSDOM } from 'jsdom'

export interface ExtractedContent {
  text: string
  metadata?: {
    title?: string
    author?: string
    pages?: number
  }
}

export async function extractTextFromPDF(buffer: Buffer): Promise<ExtractedContent> {
  try {
    const data = await pdfParse(buffer)
    
    return {
      text: data.text.trim(),
      metadata: {
        title: data.info?.Title,
        author: data.info?.Author,
        pages: data.numpages
      }
    }
  } catch (error) {
    throw new Error(`Failed to extract PDF text: ${error}`)
  }
}

export async function extractTextFromDOCX(buffer: Buffer): Promise<ExtractedContent> {
  try {
    const result = await mammoth.extractRawText({ buffer })
    
    return {
      text: result.value.trim(),
      metadata: {}
    }
  } catch (error) {
    throw new Error(`Failed to extract DOCX text: ${error}`)
  }
}

export async function extractLinkedInProfile(url: string): Promise<ExtractedContent> {
  try {
    // For MVP, we'll use a simple fetch approach
    // In production, consider using a headless browser or LinkedIn API
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
      }
    })

    if (!response.ok) {
      throw new Error(`Failed to fetch LinkedIn profile: ${response.status}`)
    }

    const html = await response.text()
    const dom = new JSDOM(html)
    const document = dom.window.document

    // Extract basic information from meta tags and structured data
    const title = document.querySelector('title')?.textContent || ''
    const description = document.querySelector('meta[name="description"]')?.getAttribute('content') || ''
    
    // Try to extract JSON-LD structured data
    const jsonLdScripts = document.querySelectorAll('script[type="application/ld+json"]')
    let structuredData = ''
    
    jsonLdScripts.forEach(script => {
      try {
        const data = JSON.parse(script.textContent || '')
        if (data['@type'] === 'Person' || data.Person) {
          structuredData += JSON.stringify(data, null, 2) + '\n'
        }
      } catch (e) {
        // Ignore malformed JSON-LD
      }
    })

    const text = `${title}\n${description}\n${structuredData}`.trim()
    
    if (!text) {
      throw new Error('No extractable content found from LinkedIn profile')
    }

    return {
      text,
      metadata: {
        title: title
      }
    }
  } catch (error) {
    throw new Error(`Failed to extract LinkedIn profile: ${error}`)
  }
}