import { 
  generateShareToken, 
  generateTweetText, 
  verifyTweet,
  generateTweetUrl 
} from '../share-verification'

// Mock fetch
global.fetch = jest.fn()

describe('Share Verification', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('generateShareToken', () => {
    it('should generate a unique token each time', () => {
      const token1 = generateShareToken()
      const token2 = generateShareToken()
      
      expect(token1).toMatch(/^[A-F0-9]{16}$/) // 16 hex characters, uppercase
      expect(token2).toMatch(/^[A-F0-9]{16}$/)
      expect(token1).not.toBe(token2)
    })
  })

  describe('generateTweetText', () => {
    it('should include the share token and domain', () => {
      const token = 'ABC123DEF456'
      const tweetText = generateTweetText(token)
      
      expect(tweetText).toContain('resume builder')
      expect(tweetText).toContain(token)
      expect(tweetText).toContain('#ResumeBuilder-ABC123DEF456')
    })

    it('should use the configured domain from environment', () => {
      const originalUrl = process.env.NEXT_PUBLIC_BASE_URL
      process.env.NEXT_PUBLIC_BASE_URL = 'https://myresumes.com'
      
      const tweetText = generateTweetText('TEST123')
      expect(tweetText).toContain('https://myresumes.com')
      
      // Restore original
      process.env.NEXT_PUBLIC_BASE_URL = originalUrl
    })
  })

  describe('generateTweetUrl', () => {
    it('should create a valid Twitter intent URL', () => {
      const token = 'TEST123'
      const url = generateTweetUrl(token)
      
      expect(url).toStartWith('https://twitter.com/intent/tweet?text=')
      expect(decodeURIComponent(url)).toContain(token)
      expect(decodeURIComponent(url)).toContain('#ResumeBuilder-TEST123')
    })
  })

  describe('verifyTweet', () => {
    it('should reject invalid Twitter URLs', async () => {
      const invalidUrls = [
        'https://facebook.com/post/123',
        'https://twitter.com/user', // Missing status
        'not-a-url',
        'https://x.com/user/something/123' // Wrong format
      ]

      for (const url of invalidUrls) {
        const result = await verifyTweet('TOKEN123', url)
        expect(result).toBe(false)
      }
    })

    it('should verify valid tweet with correct token and domain', async () => {
      const mockFetch = fetch as jest.MockedFunction<typeof fetch>
      
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          html: 'Check out this resume builder #ResumeBuilder-TOKEN123 fivedollarresume.com',
          title: 'Tweet content'
        })
      } as Response)

      const result = await verifyTweet('TOKEN123', 'https://x.com/user/status/12345')
      
      expect(result).toBe(true)
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('oembed'),
        expect.any(Object)
      )
    })

    it('should reject tweet without share token', async () => {
      const mockFetch = fetch as jest.MockedFunction<typeof fetch>
      
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          html: 'Just some random tweet about resumes',
          title: 'Tweet content'
        })
      } as Response)

      const result = await verifyTweet('TOKEN123', 'https://x.com/user/status/12345')
      expect(result).toBe(false)
    })

    it('should reject tweet without domain reference', async () => {
      const mockFetch = fetch as jest.MockedFunction<typeof fetch>
      
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          html: 'Check out this resume builder #ResumeBuilder-TOKEN123',
          title: 'Tweet with token but no domain'
        })
      } as Response)

      const result = await verifyTweet('TOKEN123', 'https://x.com/user/status/12345')
      expect(result).toBe(false)
    })

    it('should handle oEmbed API failures gracefully', async () => {
      const mockFetch = fetch as jest.MockedFunction<typeof fetch>
      
      mockFetch.mockResolvedValue({
        ok: false,
        status: 404
      } as Response)

      const result = await verifyTweet('TOKEN123', 'https://x.com/user/status/12345')
      expect(result).toBe(false)
    })

    it('should handle network errors gracefully', async () => {
      const mockFetch = fetch as jest.MockedFunction<typeof fetch>
      
      mockFetch.mockRejectedValue(new Error('Network error'))

      const result = await verifyTweet('TOKEN123', 'https://x.com/user/status/12345')
      expect(result).toBe(false)
    })

    it('should accept both twitter.com and x.com domains', async () => {
      const mockFetch = fetch as jest.MockedFunction<typeof fetch>
      
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          html: 'Check out this resume builder #ResumeBuilder-TOKEN123 fivedollarresume.com'
        })
      } as Response)

      const twitterResult = await verifyTweet('TOKEN123', 'https://twitter.com/user/status/12345')
      const xResult = await verifyTweet('TOKEN123', 'https://x.com/user/status/12345')
      
      expect(twitterResult).toBe(true)
      expect(xResult).toBe(true)
    })

    it('should extract tweet ID correctly from URL', async () => {
      const mockFetch = fetch as jest.MockedFunction<typeof fetch>
      
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          html: 'Valid tweet #ResumeBuilder-TOKEN123 fivedollarresume.com'
        })
      } as Response)

      await verifyTweet('TOKEN123', 'https://x.com/elonmusk/status/1234567890123456789')
      
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('1234567890123456789'),
        expect.any(Object)
      )
    })
  })
})