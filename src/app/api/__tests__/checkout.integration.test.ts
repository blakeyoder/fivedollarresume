/**
 * Integration tests for Stripe checkout API endpoint
 * These tests verify pricing logic, discount eligibility, and error handling
 */

import { POST } from '../checkout/route'
import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'

// Mock Stripe
jest.mock('stripe', () => {
  return jest.fn().mockImplementation(() => ({
    checkout: {
      sessions: {
        create: jest.fn()
      }
    }
  }))
})

// Mock dependencies
jest.mock('@/lib/prisma', () => ({
  prisma: {
    session: {
      findUnique: jest.fn(),
    },
    resume: {
      findUnique: jest.fn(),
    },
    payment: {
      create: jest.fn(),
    }
  }
}))

jest.mock('@/lib/session', () => ({
  getSession: jest.fn()
}))

describe('/api/checkout Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('Full Price Checkout', () => {
    it('should create checkout session for full price purchase', async () => {
      // Mock session
      const { getSession } = require('@/lib/session')
      getSession.mockResolvedValue({ sessionId: 'session-123' })

      // Mock database data
      const mockPrisma = prisma as jest.Mocked<typeof prisma>
      mockPrisma.session.findUnique.mockResolvedValue({
        id: 'session-123',
        currency: 'USD',
        discountEligible: false,
        createdAt: new Date(),
        lastSeenAt: new Date(),
        country: 'US',
        shareToken: null
      } as any)

      mockPrisma.resume.findUnique.mockResolvedValue({
        id: 'resume-123',
        sessionId: 'session-123',
        json: '{}',
        ready: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        uploadId: 'upload-123',
        templateId: 'default',
        editPatch: null,
        previewKey: null,
        finalPdfKey: null,
        finalTxtKey: null
      } as any)

      mockPrisma.payment.create.mockResolvedValue({
        id: 'payment-123',
        sessionId: 'session-123',
        stripeCheckoutId: 'cs_test_123',
        amount: 500,
        currency: 'USD',
        status: 'INIT',
        priceType: 'FULL',
        createdAt: new Date()
      } as any)

      // Mock Stripe
      const Stripe = require('stripe')
      const mockStripe = new Stripe()
      mockStripe.checkout.sessions.create.mockResolvedValue({
        id: 'cs_test_123',
        url: 'https://checkout.stripe.com/test123'
      })

      const request = new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceType: 'FULL',
          resumeId: 'resume-123'
        })
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(200)
      expect(responseData.checkoutUrl).toBe('https://checkout.stripe.com/test123')

      // Verify Stripe was called with correct amount
      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith({
        payment_method_types: ['card'],
        line_items: [{
          price_data: {
            currency: 'usd',
            product_data: {
              name: 'Professional Resume',
              description: 'Professional Resume'
            },
            unit_amount: 500, // $5.00 in cents
          },
          quantity: 1,
        }],
        mode: 'payment',
        success_url: expect.stringContaining('/success'),
        cancel_url: expect.stringContaining('/cancel'),
        client_reference_id: 'resume-123',
        metadata: {
          sessionId: 'session-123',
          resumeId: 'resume-123',
          priceType: 'FULL'
        },
        expires_at: expect.any(Number)
      })

      // Verify payment record was created
      expect(mockPrisma.payment.create).toHaveBeenCalledWith({
        data: {
          sessionId: 'session-123',
          stripeCheckoutId: 'cs_test_123',
          amount: 500,
          currency: 'USD',
          status: 'INIT',
          priceType: 'FULL'
        }
      })
    })
  })

  describe('Discount Price Checkout', () => {
    it('should create checkout session for discounted price when eligible', async () => {
      const { getSession } = require('@/lib/session')
      getSession.mockResolvedValue({ sessionId: 'session-456' })

      const mockPrisma = prisma as jest.Mocked<typeof prisma>
      mockPrisma.session.findUnique.mockResolvedValue({
        id: 'session-456',
        currency: 'USD',
        discountEligible: true, // User is eligible for discount
        createdAt: new Date(),
        lastSeenAt: new Date(),
        country: 'US',
        shareToken: 'ABCD1234'
      } as any)

      mockPrisma.resume.findUnique.mockResolvedValue({
        id: 'resume-456',
        sessionId: 'session-456'
      } as any)

      mockPrisma.payment.create.mockResolvedValue({
        id: 'payment-456',
        stripeCheckoutId: 'cs_test_456'
      } as any)

      const Stripe = require('stripe')
      const mockStripe = new Stripe()
      mockStripe.checkout.sessions.create.mockResolvedValue({
        id: 'cs_test_456',
        url: 'https://checkout.stripe.com/discount456'
      })

      const request = new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceType: 'SHARE_DISCOUNT',
          resumeId: 'resume-456'
        })
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(200)
      expect(responseData.checkoutUrl).toBe('https://checkout.stripe.com/discount456')

      // Verify Stripe was called with discounted amount
      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [{
            price_data: {
              currency: 'usd',
              product_data: {
                name: 'Professional Resume',
                description: 'Professional Resume (50% off for sharing)'
              },
              unit_amount: 250, // $2.50 in cents
            },
            quantity: 1,
          }],
          metadata: {
            sessionId: 'session-456',
            resumeId: 'resume-456',
            priceType: 'SHARE_DISCOUNT'
          }
        })
      )

      expect(mockPrisma.payment.create).toHaveBeenCalledWith({
        data: {
          sessionId: 'session-456',
          stripeCheckoutId: 'cs_test_456',
          amount: 250, // Discounted amount
          currency: 'USD',
          status: 'INIT',
          priceType: 'SHARE_DISCOUNT'
        }
      })
    })

    it('should reject discount price when user is not eligible', async () => {
      const { getSession } = require('@/lib/session')
      getSession.mockResolvedValue({ sessionId: 'session-not-eligible' })

      const mockPrisma = prisma as jest.Mocked<typeof prisma>
      mockPrisma.session.findUnique.mockResolvedValue({
        id: 'session-not-eligible',
        currency: 'USD',
        discountEligible: false, // User is NOT eligible for discount
        createdAt: new Date(),
        lastSeenAt: new Date(),
        country: 'US',
        shareToken: null
      } as any)

      mockPrisma.resume.findUnique.mockResolvedValue({
        id: 'resume-not-eligible',
        sessionId: 'session-not-eligible'
      } as any)

      const request = new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceType: 'SHARE_DISCOUNT',
          resumeId: 'resume-not-eligible'
        })
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(400)
      expect(responseData.error).toContain('Discount not available')
      expect(responseData.error).toContain('share verification')
    })
  })

  describe('Validation and Error Handling', () => {
    it('should reject request without session', async () => {
      const { getSession } = require('@/lib/session')
      getSession.mockResolvedValue(null)

      const request = new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceType: 'FULL',
          resumeId: 'resume-123'
        })
      })

      const response = await POST(request)
      expect(response.status).toBe(401)
    })

    it('should reject request with invalid price type', async () => {
      const { getSession } = require('@/lib/session')
      getSession.mockResolvedValue({ sessionId: 'session-123' })

      const request = new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceType: 'INVALID_TYPE',
          resumeId: 'resume-123'
        })
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(400)
      expect(responseData.error).toContain('Invalid price type')
    })

    it('should reject request for non-existent resume', async () => {
      const { getSession } = require('@/lib/session')
      getSession.mockResolvedValue({ sessionId: 'session-123' })

      const mockPrisma = prisma as jest.Mocked<typeof prisma>
      mockPrisma.session.findUnique.mockResolvedValue({
        id: 'session-123',
        currency: 'USD',
        discountEligible: false
      } as any)

      mockPrisma.resume.findUnique.mockResolvedValue(null) // Resume not found

      const request = new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceType: 'FULL',
          resumeId: 'non-existent-resume'
        })
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(404)
      expect(responseData.error).toBe('Resume not found')
    })

    it('should reject resume not belonging to session', async () => {
      const { getSession } = require('@/lib/session')
      getSession.mockResolvedValue({ sessionId: 'session-123' })

      const mockPrisma = prisma as jest.Mocked<typeof prisma>
      mockPrisma.session.findUnique.mockResolvedValue({
        id: 'session-123',
        currency: 'USD',
        discountEligible: false
      } as any)

      // Resume belongs to different session
      mockPrisma.resume.findUnique.mockResolvedValue({
        id: 'resume-456',
        sessionId: 'different-session-456'
      } as any)

      const request = new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceType: 'FULL',
          resumeId: 'resume-456'
        })
      })

      const response = await POST(request)
      expect(response.status).toBe(404) // Should not find resume due to session mismatch
    })

    it('should handle Stripe errors gracefully', async () => {
      const { getSession } = require('@/lib/session')
      getSession.mockResolvedValue({ sessionId: 'session-stripe-error' })

      const mockPrisma = prisma as jest.Mocked<typeof prisma>
      mockPrisma.session.findUnique.mockResolvedValue({
        id: 'session-stripe-error',
        currency: 'USD',
        discountEligible: false
      } as any)

      mockPrisma.resume.findUnique.mockResolvedValue({
        id: 'resume-stripe-error',
        sessionId: 'session-stripe-error'
      } as any)

      // Mock Stripe error
      const Stripe = require('stripe')
      const mockStripe = new Stripe()
      mockStripe.checkout.sessions.create.mockRejectedValue(new Error('Stripe API error'))

      const request = new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceType: 'FULL',
          resumeId: 'resume-stripe-error'
        })
      })

      const response = await POST(request)
      const responseData = await response.json()

      expect(response.status).toBe(500)
      expect(responseData.error).toBe('Internal server error')
    })

    it('should require both priceType and resumeId', async () => {
      const { getSession } = require('@/lib/session')
      getSession.mockResolvedValue({ sessionId: 'session-123' })

      // Test missing priceType
      let request = new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumeId: 'resume-123'
        })
      })

      let response = await POST(request)
      expect(response.status).toBe(400)

      // Test missing resumeId
      request = new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceType: 'FULL'
        })
      })

      response = await POST(request)
      expect(response.status).toBe(400)
    })
  })
})