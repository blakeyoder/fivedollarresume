import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import Stripe from 'stripe'
import { generateFinalPdf, generateTxtVersion } from '@/lib/pdf-generator'
import { ResumeJSON } from '@/types/resume'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-12-18.acacia'
})

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!

export async function POST(request: NextRequest) {
  try {
    const body = await request.text()
    const signature = request.headers.get('stripe-signature')!

    let event: Stripe.Event

    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
    } catch (err) {
      console.error('Webhook signature verification failed:', err)
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 400 }
      )
    }

    // Handle the checkout.session.completed event
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session
      
      await handlePaymentSuccess(session)
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Webhook error:', error)
    return NextResponse.json(
      { error: 'Webhook handler failed' },
      { status: 500 }
    )
  }
}

async function handlePaymentSuccess(checkoutSession: Stripe.Checkout.Session) {
  try {
    const { metadata, client_reference_id: resumeId } = checkoutSession

    if (!metadata || !resumeId) {
      console.error('Missing metadata or client_reference_id in checkout session')
      return
    }

    const { sessionId, priceType } = metadata

    // Update payment record
    const payment = await prisma.payment.update({
      where: { stripeCheckoutId: checkoutSession.id },
      data: { status: 'PAID' }
    })

    // Get resume data
    const resume = await prisma.resume.findUnique({
      where: { id: resumeId as string }
    })

    if (!resume) {
      console.error('Resume not found:', resumeId)
      return
    }

    const resumeData: ResumeJSON = JSON.parse(resume.json)

    // Generate final PDF and TXT versions
    const [pdfResult, txtResult] = await Promise.all([
      generateFinalPdf(resumeData, sessionId),
      generateTxtVersion(resumeData, sessionId)
    ])

    // Update resume record with final file keys and mark as ready
    await prisma.resume.update({
      where: { id: resumeId as string },
      data: {
        finalPdfKey: pdfResult.storageKey,
        finalTxtKey: txtResult.storageKey,
        ready: true
      }
    })

    console.log('Payment processed successfully for resume:', resumeId)
  } catch (error) {
    console.error('Payment processing failed:', error)
    throw error
  }
}