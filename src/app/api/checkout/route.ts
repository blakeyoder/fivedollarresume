import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import Stripe from 'stripe'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-12-18.acacia'
})

export async function POST(request: NextRequest) {
  try {
    // Check session
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { priceType, resumeId } = await request.json()

    if (!priceType || !resumeId) {
      return NextResponse.json(
        { error: 'Price type and resume ID are required' },
        { status: 400 }
      )
    }

    // Validate price type
    if (!['FULL', 'SHARE_DISCOUNT'].includes(priceType)) {
      return NextResponse.json(
        { error: 'Invalid price type' },
        { status: 400 }
      )
    }

    // Get session data to check discount eligibility
    const sessionData = await prisma.session.findUnique({
      where: { id: session.sessionId }
    })

    if (!sessionData) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    // Verify resume belongs to session
    const resume = await prisma.resume.findUnique({
      where: { 
        id: resumeId,
        sessionId: session.sessionId
      }
    })

    if (!resume) {
      return NextResponse.json({ error: 'Resume not found' }, { status: 404 })
    }

    // Check discount eligibility
    if (priceType === 'SHARE_DISCOUNT' && !sessionData.discountEligible) {
      return NextResponse.json(
        { error: 'Discount not available. Please complete the share verification first.' },
        { status: 400 }
      )
    }

    // Determine price and amount
    let amount: number
    let priceId: string | undefined

    if (priceType === 'SHARE_DISCOUNT') {
      amount = 250 // $2.50 in cents
      priceId = process.env.STRIPE_PRICE_DISCOUNT
    } else {
      amount = 500 // $5.00 in cents  
      priceId = process.env.STRIPE_PRICE_FULL
    }

    // Create checkout session
    const checkoutSession = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: sessionData.currency.toLowerCase(),
            product_data: {
              name: 'Professional Resume',
              description: priceType === 'SHARE_DISCOUNT' 
                ? 'Professional Resume (50% off for sharing)' 
                : 'Professional Resume'
            },
            unit_amount: amount,
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url: `${process.env.NEXT_PUBLIC_BASE_URL}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXT_PUBLIC_BASE_URL}/cancel`,
      client_reference_id: resumeId,
      metadata: {
        sessionId: session.sessionId,
        resumeId: resumeId,
        priceType: priceType
      },
      expires_at: Math.floor(Date.now() / 1000) + (30 * 60), // 30 minutes
    })

    // Create payment record
    const payment = await prisma.payment.create({
      data: {
        sessionId: session.sessionId,
        stripeCheckoutId: checkoutSession.id,
        amount,
        currency: sessionData.currency,
        status: 'INIT',
        priceType: priceType as 'FULL' | 'SHARE_DISCOUNT'
      }
    })

    return NextResponse.json({
      checkoutUrl: checkoutSession.url
    })
  } catch (error) {
    console.error('Checkout error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}