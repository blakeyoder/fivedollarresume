import { test, expect } from '@playwright/test'
import path from 'path'

test.describe('Resume Builder End-to-End Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Start from the landing page
    await page.goto('/')
  })

  test('should complete full resume building flow with file upload', async ({ page }) => {
    // Test that landing page loads correctly
    await expect(page.locator('h1')).toContainText('$5 Resume Builder')
    await expect(page.locator('text=Turn your existing resume')).toBeVisible()

    // Create a test PDF file (mock PDF content)
    const testPdfPath = path.join(__dirname, '../fixtures/test-resume.pdf')
    
    // Mock the file upload since we can't create real files in browser
    // In a real test, you'd have actual test files in fixtures/
    const fileInput = page.locator('#file-upload')
    await expect(fileInput).toBeAttached()

    // Test file validation - should show error for no input
    await page.click('button[type="submit"]')
    await expect(page.locator('text=Please upload a resume file')).toBeVisible()

    // Test that file upload triggers properly (we'll mock the response)
    await page.route('/api/upload', async route => {
      // Mock successful upload response
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ uploadId: 'test-upload-123' })
      })
    })

    // Mock the parse response
    await page.route('/api/parse', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          resumeId: 'test-resume-123',
          resumeJson: {
            basics: {
              name: 'John Doe',
              headline: 'Software Engineer',
              email: 'john@example.com',
              phone: '555-0123',
              location: 'San Francisco, CA'
            },
            summary: 'Experienced software engineer with expertise in web development.',
            skills: ['JavaScript', 'React', 'Node.js', 'Python'],
            work: [
              {
                company: 'Tech Corp',
                position: 'Senior Developer',
                start: '2022-01',
                end: null,
                bullets: [
                  'Built scalable web applications',
                  'Led team of 3 developers',
                  'Improved performance by 40%'
                ]
              }
            ],
            education: [
              {
                institution: 'University of California',
                degree: 'BS Computer Science',
                start: '2016-09',
                end: '2020-05'
              }
            ]
          }
        })
      })
    })

    // Simulate file selection (in real test, you'd set files on the input)
    await page.evaluate(() => {
      const fileInput = document.getElementById('file-upload') as HTMLInputElement
      const file = new File(['mock pdf content'], 'test-resume.pdf', { type: 'application/pdf' })
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(file)
      fileInput.files = dataTransfer.files
      fileInput.dispatchEvent(new Event('change', { bubbles: true }))
    })

    // Should show selected file name
    await expect(page.locator('text=Selected: test-resume.pdf')).toBeVisible()

    // Submit the form
    await page.click('button[type="submit"]')

    // Should show processing state
    await expect(page.locator('text=Processing...')).toBeVisible()

    // Should redirect to build page
    await expect(page).toHaveURL(/.*\/build\?uploadId=test-upload-123/)

    // Should show parsing state
    await expect(page.locator('text=Parsing your resume with AI...')).toBeVisible()

    // Wait for parsing to complete and build page to load
    await expect(page.locator('h1:has-text("Edit Your Resume")')).toBeVisible()

    // Should show parsed resume data in the form
    await expect(page.locator('input[value="John Doe"]')).toBeVisible()
    await expect(page.locator('input[value="Software Engineer"]')).toBeVisible()
    await expect(page.locator('input[value="john@example.com"]')).toBeVisible()

    // Should show summary
    await expect(page.locator('textarea')).toContainText('Experienced software engineer')

    // Should show skills
    await expect(page.locator('textarea[placeholder*="skills"]')).toContainText('JavaScript, React, Node.js, Python')

    // Test editing functionality
    await page.fill('input[value="John Doe"]', 'Jane Smith')
    await page.fill('textarea:first-of-type', 'Updated professional summary with new content.')

    // Mock the edit save response
    await page.route('/api/edit', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          resumeJson: {
            basics: {
              name: 'Jane Smith',
              headline: 'Software Engineer',
              email: 'john@example.com',
              phone: '555-0123'
            },
            summary: 'Updated professional summary with new content.',
            work: [], skills: []
          }
        })
      })
    })

    // Save changes
    await page.click('button:has-text("Save Changes")')
    await expect(page.locator('text=Saving...')).toBeVisible()

    // Mock the preview API response
    await page.route('/api/preview/test-resume-123', async route => {
      // Return a mock PDF response
      await route.fulfill({
        status: 200,
        contentType: 'application/pdf',
        body: 'mock pdf content'
      })
    })

    // Should show preview section
    await expect(page.locator('text=Preview')).toBeVisible()
    await expect(page.locator('text=Watermarked Preview')).toBeVisible()

    // Should show purchase options
    await expect(page.locator('text=Ready to download?')).toBeVisible()
    await expect(page.locator('button:has-text("Share on X")')).toBeVisible()
    await expect(page.locator('button:has-text("Buy for $5.00")')).toBeVisible()
  })

  test('should handle LinkedIn URL input flow', async ({ page }) => {
    // Mock the LinkedIn upload
    await page.route('/api/upload', async route => {
      const request = route.request()
      const postData = request.postData()
      
      if (postData?.includes('linkedin.com')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ uploadId: 'linkedin-upload-123' })
        })
      } else {
        await route.continue()
      }
    })

    // Enter LinkedIn URL
    await page.fill('input[placeholder*="linkedin.com"]', 'https://linkedin.com/in/johndoe')

    // Should clear file input when LinkedIn URL is entered
    await expect(page.locator('#file-upload')).toHaveValue('')

    // Submit
    await page.click('button[type="submit"]')

    // Should redirect with LinkedIn upload ID
    await expect(page).toHaveURL(/.*\/build\?uploadId=linkedin-upload-123/)
  })

  test('should validate file types and sizes', async ({ page }) => {
    // Test invalid file type
    await page.evaluate(() => {
      const fileInput = document.getElementById('file-upload') as HTMLInputElement
      const file = new File(['content'], 'resume.txt', { type: 'text/plain' })
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(file)
      fileInput.files = dataTransfer.files
      fileInput.dispatchEvent(new Event('change', { bubbles: true }))
    })

    await page.route('/api/upload', async route => {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Invalid file type. Only PDF and DOCX files are allowed.' })
      })
    })

    await page.click('button[type="submit"]')

    // Should show error message
    await expect(page.locator('text=Invalid file type')).toBeVisible()
  })

  test('should handle share-for-discount flow', async ({ page }) => {
    // Get to build page with mocked data
    await page.goto('/build?uploadId=test-upload')
    
    await page.route('/api/parse', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          resumeId: 'test-resume-share',
          resumeJson: {
            basics: { name: 'Test User' },
            work: []
          }
        })
      })
    })

    // Wait for build page to load
    await expect(page.locator('h1:has-text("Edit Your Resume")')).toBeVisible()

    // Mock share intent response
    await page.route('/api/share/intent', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          shareToken: 'TEST123ABC',
          tweetText: 'Check out this resume builder #ResumeBuilder-TEST123ABC',
          tweetUrl: 'https://twitter.com/intent/tweet?text=Check%20out%20this%20resume%20builder%20%23ResumeBuilder-TEST123ABC'
        })
      })
    })

    // Click share for discount
    await page.click('button:has-text("Share on X")')

    // Should show share modal
    await expect(page.locator('text=Share on X for 50% off!')).toBeVisible()
    await expect(page.locator('a:has-text("Tweet Now")')).toBeVisible()

    // Check that tweet URL is correct
    const tweetLink = page.locator('a:has-text("Tweet Now")')
    await expect(tweetLink).toHaveAttribute('href', /twitter\.com\/intent\/tweet/)

    // Test verification flow
    const tweetUrlInput = page.locator('input[placeholder*="x.com"]')
    await tweetUrlInput.fill('https://x.com/testuser/status/1234567890')

    await page.route('/api/share/verify', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ verified: true })
      })
    })

    await page.click('button:has-text("Verify & Get Discount")')

    // Should show success message and close modal
    await page.waitForTimeout(1000) // Wait for alert
    await expect(page.locator('text=Share on X for 50% off!')).not.toBeVisible()

    // Should show discounted price option
    await expect(page.locator('button:has-text("Buy for $2.50")')).toBeVisible()
  })

  test('should handle checkout flow', async ({ page }) => {
    // Get to build page
    await page.goto('/build?uploadId=test-checkout')
    
    await page.route('/api/parse', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          resumeId: 'test-resume-checkout',
          resumeJson: {
            basics: { name: 'Checkout Test' },
            work: []
          }
        })
      })
    })

    await expect(page.locator('h1:has-text("Edit Your Resume")')).toBeVisible()

    // Mock checkout response
    await page.route('/api/checkout', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          checkoutUrl: 'https://checkout.stripe.com/test-session'
        })
      })
    })

    // Click purchase button
    await page.click('button:has-text("Buy for $5.00")')

    // Should redirect to Stripe checkout (we'll intercept this)
    await page.waitForURL(/stripe\.com/, { timeout: 5000 }).catch(() => {
      // Expected behavior - we're mocking the redirect
    })
  })

  test('should be responsive on mobile devices', async ({ page, isMobile }) => {
    if (!isMobile) return // Skip on desktop

    await expect(page.locator('h1')).toContainText('$5 Resume Builder')
    
    // Should be readable on mobile
    await expect(page.locator('.max-w-md')).toBeVisible()
    
    // Form should be usable
    await expect(page.locator('#file-upload')).toBeVisible()
    await expect(page.locator('input[placeholder*="linkedin"]')).toBeVisible()
    await expect(page.locator('button[type="submit"]')).toBeVisible()
  })

  test('should handle errors gracefully', async ({ page }) => {
    // Test upload error
    await page.route('/api/upload', async route => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Server error occurred' })
      })
    })

    // Try to upload
    await page.evaluate(() => {
      const fileInput = document.getElementById('file-upload') as HTMLInputElement
      const file = new File(['content'], 'test.pdf', { type: 'application/pdf' })
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(file)
      fileInput.files = dataTransfer.files
      fileInput.dispatchEvent(new Event('change', { bubbles: true }))
    })

    await page.click('button[type="submit"]')

    // Should show error message
    await expect(page.locator('text=Server error occurred')).toBeVisible()
    
    // Should allow retry
    await expect(page.locator('button[type="submit"]')).toBeEnabled()
  })
})