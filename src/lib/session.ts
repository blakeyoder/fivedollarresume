import { cookies } from 'next/headers'
import { NextRequest } from 'next/server'
import { SignJWT, jwtVerify } from 'jose'
import { prisma } from './prisma'

const SESSION_COOKIE_NAME = 'rb_session'
const SECRET_KEY = new TextEncoder().encode(process.env.SESSION_SECRET || 'fallback-secret-key')

export interface SessionData {
  sessionId: string
  createdAt: number
}

export async function createSession() {
  // Create new session in database
  const session = await prisma.session.create({
    data: {}
  })

  // Create JWT token
  const token = await new SignJWT({ sessionId: session.id, createdAt: Date.now() })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('24h')
    .sign(SECRET_KEY)

  return { session, token }
}

export async function getSession(): Promise<{ sessionId: string } | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value

    if (!token) {
      return null
    }

    const { payload } = await jwtVerify(token, SECRET_KEY)
    const sessionData = payload as SessionData

    // Update lastSeenAt
    await prisma.session.update({
      where: { id: sessionData.sessionId },
      data: { lastSeenAt: new Date() }
    })

    return { sessionId: sessionData.sessionId }
  } catch (error) {
    console.error('Session verification failed:', error)
    return null
  }
}

export async function getSessionFromRequest(request: NextRequest): Promise<{ sessionId: string } | null> {
  try {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value

    if (!token) {
      return null
    }

    const { payload } = await jwtVerify(token, SECRET_KEY)
    const sessionData = payload as SessionData

    return { sessionId: sessionData.sessionId }
  } catch (error) {
    console.error('Session verification failed:', error)
    return null
  }
}

export async function getOrCreateSession(): Promise<{ sessionId: string; token?: string }> {
  const existingSession = await getSession()
  
  if (existingSession) {
    return existingSession
  }

  const { session, token } = await createSession()
  return { sessionId: session.id, token }
}