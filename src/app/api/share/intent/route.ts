import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { createShareVerification } from '@/lib/share-verification'

export async function POST(request: NextRequest) {
  try {
    // Check session
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Create share verification
    const shareData = await createShareVerification(session.sessionId, 'X_INTENT')
    
    return NextResponse.json({
      shareToken: shareData.shareToken,
      tweetText: shareData.tweetText,
      tweetUrl: shareData.tweetUrl
    })
  } catch (error) {
    console.error('Share intent error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}