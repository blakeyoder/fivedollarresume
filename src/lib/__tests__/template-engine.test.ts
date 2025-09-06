import { generateResumeHTML } from '../template-engine'
import { ResumeJSON } from '@/types/resume'

describe('Template Engine', () => {
  const mockResumeData: ResumeJSON = {
    basics: {
      name: 'John Doe',
      headline: 'Software Engineer',
      email: 'john@example.com',
      phone: '555-0123',
      location: 'San Francisco, CA',
      links: ['https://linkedin.com/in/johndoe', 'https://github.com/johndoe']
    },
    summary: 'Experienced software engineer with 5+ years in web development.',
    skills: ['JavaScript', 'React', 'Node.js', 'Python'],
    work: [
      {
        company: 'Tech Corp',
        position: 'Senior Developer',
        start: '2022-01',
        end: null,
        location: 'San Francisco, CA',
        bullets: [
          'Built scalable applications serving 100k+ users',
          'Led team of 3 junior developers',
          'Reduced load times by 40% through optimization'
        ]
      },
      {
        company: 'StartupXYZ',
        position: 'Full Stack Developer',
        start: '2020-06',
        end: '2021-12',
        bullets: ['Developed MVP from scratch', 'Integrated payment systems']
      }
    ],
    education: [
      {
        institution: 'University of California',
        degree: 'BS Computer Science',
        start: '2016-09',
        end: '2020-05'
      }
    ],
    certifications: ['AWS Certified Developer', 'Google Cloud Professional']
  }

  describe('generateResumeHTML', () => {
    it('should generate valid HTML with all sections', () => {
      const html = generateResumeHTML(mockResumeData)
      
      // Should be valid HTML
      expect(html).toContain('<!DOCTYPE html>')
      expect(html).toContain('<html lang="en">')
      expect(html).toContain('</html>')
      
      // Should include all basic information
      expect(html).toContain('John Doe')
      expect(html).toContain('Software Engineer')
      expect(html).toContain('john@example.com')
      expect(html).toContain('555-0123')
      expect(html).toContain('San Francisco, CA')
      
      // Should include links
      expect(html).toContain('https://linkedin.com/in/johndoe')
      expect(html).toContain('https://github.com/johndoe')
      
      // Should include summary
      expect(html).toContain('Experienced software engineer')
      
      // Should include skills
      expect(html).toContain('JavaScript')
      expect(html).toContain('React')
      expect(html).toContain('Node.js')
      
      // Should include work experience
      expect(html).toContain('Tech Corp')
      expect(html).toContain('Senior Developer')
      expect(html).toContain('Built scalable applications')
      
      // Should include education
      expect(html).toContain('University of California')
      expect(html).toContain('BS Computer Science')
      
      // Should include certifications
      expect(html).toContain('AWS Certified Developer')
    })

    it('should handle missing optional fields gracefully', () => {
      const minimalResume: ResumeJSON = {
        basics: {
          name: 'Jane Smith'
        },
        work: [{
          company: 'Company Inc',
          position: 'Developer'
        }]
      }

      const html = generateResumeHTML(minimalResume)
      
      expect(html).toContain('Jane Smith')
      expect(html).toContain('Company Inc')
      expect(html).toContain('Developer')
      
      // Should not break with missing fields
      expect(html).toContain('<!DOCTYPE html>')
      expect(html).toContain('</html>')
    })

    it('should properly escape HTML in user content to prevent XSS', () => {
      const maliciousResume: ResumeJSON = {
        basics: {
          name: '<script>alert("xss")</script>Jane',
          headline: '<img src="x" onerror="alert(1)">',
          email: 'test@example.com"onload="alert(2)"'
        },
        summary: '<iframe src="javascript:alert(3)">Evil content</iframe>',
        work: [{
          company: '<b onclick="alert(4)">Evil Corp</b>',
          position: 'Developer</title><script>alert(5)</script>',
          bullets: ['<a href="javascript:alert(6)">Click me</a>']
        }]
      }

      const html = generateResumeHTML(maliciousResume)
      
      // Should escape all HTML tags and attributes
      expect(html).toContain('&lt;script&gt;')
      expect(html).toContain('&lt;img')
      expect(html).toContain('&lt;iframe')
      expect(html).toContain('&lt;b')
      expect(html).toContain('&lt;/title&gt;')
      expect(html).toContain('&lt;a')
      
      // Should not contain unescaped HTML
      expect(html).not.toMatch(/<script[^>]*>/)
      expect(html).not.toMatch(/<img[^>]*onerror/)
      expect(html).not.toMatch(/<iframe[^>]*>/)
      expect(html).not.toMatch(/onclick=/)
      expect(html).not.toMatch(/onload=/)
      expect(html).not.toMatch(/javascript:/)
    })

    it('should handle current employment (end: null) correctly', () => {
      const html = generateResumeHTML(mockResumeData)
      
      // First job has end: null, should show "Present"
      expect(html).toContain('2022-01 - Present')
      
      // Second job has end date, should show actual date
      expect(html).toContain('2020-06 - 2021-12')
    })

    it('should limit and display work experience bullets correctly', () => {
      const resumeWithManyBullets: ResumeJSON = {
        basics: { name: 'Test' },
        work: [{
          company: 'Test Corp',
          position: 'Developer',
          bullets: [
            'Bullet 1', 'Bullet 2', 'Bullet 3', 'Bullet 4',
            'Bullet 5', 'Bullet 6', 'Bullet 7', 'Bullet 8', 'Bullet 9'
          ]
        }]
      }

      const html = generateResumeHTML(resumeWithManyBullets)
      
      // Should show all bullets (template doesn't enforce 7-bullet limit, that's in the parser)
      expect(html).toContain('Bullet 1')
      expect(html).toContain('Bullet 7')
      expect(html).toContain('Bullet 8')
      
      // Should use bullet points
      expect(html).toMatch(/bullet.*:before.*content.*"•"/)
    })

    it('should apply proper CSS styling for professional appearance', () => {
      const html = generateResumeHTML(mockResumeData)
      
      // Should include CSS styles
      expect(html).toContain('<style>')
      expect(html).toContain('font-family')
      expect(html).toContain('.header')
      expect(html).toContain('.section-title')
      expect(html).toContain('.experience-item')
      
      // Should include print styles
      expect(html).toContain('@media print')
      expect(html).toContain('break-inside: avoid')
    })

    it('should handle empty arrays and null values without breaking', () => {
      const emptyResume: ResumeJSON = {
        basics: { name: 'Empty Test' },
        work: [],
        skills: [],
        education: [],
        certifications: []
      }

      const html = generateResumeHTML(emptyResume)
      
      expect(html).toContain('Empty Test')
      expect(html).toContain('<!DOCTYPE html>')
      expect(html).toContain('</html>')
      
      // Should not show empty sections
      expect(html).not.toContain('Technical Skills')
      expect(html).not.toContain('Professional Experience')
      expect(html).not.toContain('Education')
      expect(html).not.toContain('Certifications')
    })

    it('should generate unique, professional-looking resume layout', () => {
      const html = generateResumeHTML(mockResumeData)
      
      // Should have clear visual hierarchy
      expect(html).toContain('text-3xl') // Large name
      expect(html).toContain('text-center') // Centered header
      expect(html).toContain('border-bottom') // Section dividers
      
      // Should have professional colors (blue theme)
      expect(html).toMatch(/#2c3e50|#3498db/)
      
      // Should be print-optimized
      expect(html).toContain('margin')
      expect(html).toContain('A4')
    })
  })
})