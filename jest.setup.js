import '@testing-library/jest-dom'

// Mock Next.js router
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    forward: jest.fn(),
    refresh: jest.fn(),
  }),
  useSearchParams: () => ({
    get: jest.fn(),
  }),
  usePathname: () => '/',
}))

// Mock environment variables
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test_resume_builder'
process.env.OPENAI_API_KEY = 'test-key'
process.env.STRIPE_SECRET_KEY = 'sk_test_123'
process.env.SESSION_SECRET = 'test-secret-key-for-testing-only'