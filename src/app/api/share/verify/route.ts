import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { verifyAndUpdateSession } from '@/lib/share-verification'

export async function POST(request: NextRequest) {
  try {
    // Check session
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { shareToken, tweetUrl } = await request.json()

    if (!shareToken || !tweetUrl) {
      return NextResponse.json(
        { error: 'Share token and tweet URL are required' },
        { status: 400 }
      )
    }

    // Verify and update session
    const result = await verifyAndUpdateSession(session.sessionId, shareToken, tweetUrl)
    
    return NextResponse.json({
      verified: result.verified,
      error: result.error
    })
  } catch (error) {
    console.error('Share verify error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}