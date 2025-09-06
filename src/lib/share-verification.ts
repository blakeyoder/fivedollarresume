import crypto from 'crypto'
import { prisma } from './prisma'

export function generateShareToken(): string {
  return crypto.randomBytes(8).toString('hex').toUpperCase()
}

export function generateTweetText(shareToken: string): string {
  const baseText = "Just built my professional resume in minutes! 🚀 Check out this amazing resume builder"
  const domain = process.env.NEXT_PUBLIC_BASE_URL || 'https://fivedollarresume.com'
  const hashtag = `#ResumeBuilder-${shareToken}`
  
  return `${baseText} ${domain} ${hashtag}`
}

export function generateTweetUrl(shareToken: string): string {
  const tweetText = generateTweetText(shareToken)
  const encodedText = encodeURIComponent(tweetText)
  
  return `https://twitter.com/intent/tweet?text=${encodedText}`
}

export async function verifyTweet(shareToken: string, tweetUrl: string): Promise<boolean> {
  try {
    // Basic URL validation
    const tweetUrlRegex = /^https?:\/\/(twitter\.com|x\.com)\/[a-zA-Z0-9_]+\/status\/(\d+)/
    const match = tweetUrl.match(tweetUrlRegex)
    
    if (!match) {
      return false
    }
    
    const tweetId = match[2]
    
    // Fetch tweet content using oEmbed (no auth required)
    const oembedUrl = `https://publish.twitter.com/oembed?url=${encodeURIComponent(tweetUrl)}&omit_script=true`
    
    const response = await fetch(oembedUrl, {
      headers: {
        'User-Agent': 'ResumeBuilder/1.0'
      },
      // Add timeout
      signal: AbortSignal.timeout(10000) // 10 second timeout
    })
    
    if (!response.ok) {
      console.warn(`oEmbed fetch failed: ${response.status}`)
      return false
    }
    
    const oembedData = await response.json()
    
    // Check if the tweet contains our share token
    const tweetText = oembedData.html || oembedData.title || ''
    const containsToken = tweetText.includes(shareToken)
    const containsDomain = tweetText.includes('fivedollarresume') || 
                          tweetText.includes(process.env.NEXT_PUBLIC_BASE_URL || '')
    
    // Check if tweet is recent (within last 30 minutes)
    const now = new Date()
    const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000)
    
    // For oEmbed, we can't get the exact timestamp easily, so we'll be permissive
    // In a production app, you'd want to use Twitter API v2 for more accurate verification
    
    return containsToken && containsDomain
  } catch (error) {
    console.error('Tweet verification failed:', error)
    return false
  }
}

export async function createShareVerification(sessionId: string, method: 'X_INTENT' | 'URL_MANUAL') {
  const shareToken = generateShareToken()
  
  // Update session with share token and mark as eligible temporarily
  await prisma.session.update({
    where: { id: sessionId },
    data: { 
      shareToken,
      discountEligible: false // Will be set to true after verification
    }
  })
  
  // Create verification record
  const verification = await prisma.shareVerification.create({
    data: {
      sessionId,
      method,
      status: 'PENDING'
    }
  })
  
  return {
    shareToken,
    verificationId: verification.id,
    tweetText: generateTweetText(shareToken),
    tweetUrl: generateTweetUrl(shareToken)
  }
}

export async function verifyAndUpdateSession(
  sessionId: string, 
  shareToken: string, 
  tweetUrl: string
): Promise<{ verified: boolean; error?: string }> {
  try {
    // Verify the session has the correct share token
    const session = await prisma.session.findUnique({
      where: { id: sessionId }
    })
    
    if (!session || session.shareToken !== shareToken) {
      return { verified: false, error: 'Invalid share token' }
    }
    
    // Check if already verified
    if (session.discountEligible) {
      return { verified: true }
    }
    
    // Verify the tweet
    const isValidTweet = await verifyTweet(shareToken, tweetUrl)
    
    if (!isValidTweet) {
      // Update verification as failed
      await prisma.shareVerification.updateMany({
        where: { 
          sessionId,
          status: 'PENDING'
        },
        data: {
          status: 'FAILED',
          tweetUrl,
          evidence: JSON.stringify({ error: 'Tweet verification failed' })
        }
      })
      
      return { verified: false, error: 'Tweet verification failed' }
    }
    
    // Mark session as discount eligible
    await prisma.session.update({
      where: { id: sessionId },
      data: { discountEligible: true }
    })
    
    // Update verification as successful
    await prisma.shareVerification.updateMany({
      where: { 
        sessionId,
        status: 'PENDING'
      },
      data: {
        status: 'VERIFIED',
        tweetUrl,
        evidence: JSON.stringify({ 
          verified: true, 
          verifiedAt: new Date().toISOString() 
        })
      }
    })
    
    return { verified: true }
  } catch (error) {
    console.error('Share verification error:', error)
    return { verified: false, error: 'Verification system error' }
  }
}