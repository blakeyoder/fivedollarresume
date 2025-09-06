import { parseResumeWithLLM, polishBullets } from '../llm-parser'

// Mock OpenAI
jest.mock('openai', () => {
  return jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: jest.fn()
      }
    }
  }))
})

describe('LLM Parser', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('parseResumeWithLLM', () => {
    it('should parse a valid resume text into structured JSON', async () => {
      const mockOpenAI = require('openai')
      const mockInstance = new mockOpenAI()
      
      mockInstance.chat.completions.create.mockResolvedValue({
        choices: [{
          message: {
            content: JSON.stringify({
              basics: {
                name: 'John Doe',
                email: 'john@example.com',
                phone: '555-0123'
              },
              work: [{
                company: 'Tech Corp',
                position: 'Software Engineer',
                start: '2022-01',
                end: '2024-01',
                bullets: ['Built scalable applications', 'Led team of 3 developers']
              }]
            })
          }
        }]
      })

      const resumeText = `
        John Doe
        john@example.com
        555-0123
        
        Software Engineer at Tech Corp (Jan 2022 - Jan 2024)
        - Built scalable applications
        - Led team of 3 developers
      `

      const result = await parseResumeWithLLM(resumeText)

      expect(result.basics.name).toBe('John Doe')
      expect(result.basics.email).toBe('john@example.com')
      expect(result.work).toHaveLength(1)
      expect(result.work[0].company).toBe('Tech Corp')
      expect(result.work[0].bullets).toContain('Built scalable applications')
    })

    it('should handle malformed JSON by attempting repair', async () => {
      const mockOpenAI = require('openai')
      const mockInstance = new mockOpenAI()
      
      // First call returns malformed JSON
      // Second call (repair) returns valid JSON
      mockInstance.chat.completions.create
        .mockResolvedValueOnce({
          choices: [{
            message: {
              content: '{ "basics": { "name": "John" } "work": [] }' // Missing comma
            }
          }]
        })
        .mockResolvedValueOnce({
          choices: [{
            message: {
              content: '{ "basics": { "name": "John" }, "work": [] }'
            }
          }]
        })

      const result = await parseResumeWithLLM('test text')

      expect(result.basics.name).toBe('John')
      expect(result.work).toEqual([])
      expect(mockInstance.chat.completions.create).toHaveBeenCalledTimes(2)
    })

    it('should throw error when LLM returns empty response', async () => {
      const mockOpenAI = require('openai')
      const mockInstance = new mockOpenAI()
      
      mockInstance.chat.completions.create.mockResolvedValue({
        choices: [{
          message: {
            content: ''
          }
        }]
      })

      await expect(parseResumeWithLLM('test text')).rejects.toThrow('Empty response from LLM')
    })

    it('should enforce bullet point limits (max 7 bullets, max 220 chars each)', async () => {
      const mockOpenAI = require('openai')
      const mockInstance = new mockOpenAI()
      
      const longBullets = Array.from({ length: 10 }, (_, i) => 
        `This is a very long bullet point that exceeds the 220 character limit and should be truncated to ensure it meets our requirements for resume formatting and readability in professional documents ${'x'.repeat(50)} - ${i}`
      )
      
      mockInstance.chat.completions.create.mockResolvedValue({
        choices: [{
          message: {
            content: JSON.stringify({
              basics: { name: 'Test' },
              work: [{
                company: 'Test Corp',
                position: 'Developer',
                bullets: longBullets
              }]
            })
          }
        }]
      })

      const result = await parseResumeWithLLM('test text')

      // Should limit to 7 bullets
      expect(result.work[0].bullets).toHaveLength(7)
      
      // Each bullet should be max 220 characters
      result.work[0].bullets?.forEach(bullet => {
        expect(bullet.length).toBeLessThanOrEqual(220)
      })
    })
  })

  describe('polishBullets', () => {
    it('should improve bullet points with action verbs and metrics', async () => {
      const mockOpenAI = require('openai')
      const mockInstance = new mockOpenAI()
      
      mockInstance.chat.completions.create.mockResolvedValue({
        choices: [{
          message: {
            content: JSON.stringify([
              'Developed 3 web applications using React and Node.js',
              'Managed team of 5 developers, improving delivery time by 40%'
            ])
          }
        }]
      })

      const originalBullets = [
        'I worked on some web apps',
        'Was responsible for managing people'
      ]

      const polished = await polishBullets(originalBullets)

      expect(polished).toHaveLength(2)
      expect(polished[0]).toContain('Developed')
      expect(polished[1]).toContain('Managed')
      expect(polished[1]).toMatch(/\d+/) // Should contain numbers/metrics
    })

    it('should return original bullets if polishing fails', async () => {
      const mockOpenAI = require('openai')
      const mockInstance = new mockOpenAI()
      
      mockInstance.chat.completions.create.mockRejectedValue(new Error('API Error'))

      const originalBullets = ['Original bullet 1', 'Original bullet 2']
      const result = await polishBullets(originalBullets)

      expect(result).toEqual(originalBullets)
    })

    it('should ensure polished bullets stay within 220 character limit', async () => {
      const mockOpenAI = require('openai')
      const mockInstance = new mockOpenAI()
      
      const longBullet = 'A'.repeat(250) // 250 characters
      
      mockInstance.chat.completions.create.mockResolvedValue({
        choices: [{
          message: {
            content: JSON.stringify([longBullet])
          }
        }]
      })

      const result = await polishBullets(['test'])

      expect(result[0].length).toBeLessThanOrEqual(220)
    })
  })
})