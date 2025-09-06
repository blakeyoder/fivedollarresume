# $5 Resume Builder

A professional resume builder that converts existing resumes or LinkedIn profiles into polished, ATS-friendly resumes for just $5. Share on X (Twitter) for 50% off!

## Features

- 📄 **Multiple Input Methods**: Upload PDF/DOCX files or provide LinkedIn profile URL
- 🤖 **AI-Powered Parsing**: Uses OpenAI to intelligently extract and structure resume data
- ✏️ **Easy Editing**: Simple form-based editing interface
- 👀 **Live Preview**: Watermarked preview before purchase
- 💰 **Share for Discount**: 50% off when shared on X (Twitter)
- 🔒 **Copy Protection**: Generated PDFs have copy restrictions
- 📱 **Mobile Friendly**: Responsive design works on all devices
- ⚡ **Fast Generation**: Professional resumes ready in seconds

## Tech Stack

- **Frontend**: Next.js 15, React, TypeScript, Tailwind CSS
- **Backend**: Next.js API Routes, Prisma ORM
- **Database**: PostgreSQL
- **Authentication**: JWT-based sessions (no accounts required)
- **File Storage**: AWS S3 or Cloudflare R2 (with local fallback)
- **PDF Generation**: Puppeteer + Chrome headless
- **Payments**: Stripe Checkout
- **AI**: OpenAI GPT-4o-mini for resume parsing
- **Testing**: Jest, Testing Library, Playwright

## Project Structure

```
fivedollarresume/
├── src/
│   ├── app/                 # Next.js App Router pages
│   │   ├── api/            # API endpoints
│   │   │   ├── upload/     # File upload handling
│   │   │   ├── parse/      # Resume parsing with AI
│   │   │   ├── edit/       # Resume editing
│   │   │   ├── preview/    # Watermarked PDF preview
│   │   │   ├── share/      # Social sharing for discounts
│   │   │   ├── checkout/   # Stripe payment flow
│   │   │   ├── download/   # File download with authentication
│   │   │   └── stripe/     # Webhook handling
│   │   ├── build/          # Resume editing interface
│   │   ├── success/        # Payment success page
│   │   └── cancel/         # Payment cancellation page
│   ├── lib/                # Core business logic
│   │   ├── prisma.ts       # Database client
│   │   ├── session.ts      # Session management
│   │   ├── storage.ts      # File storage abstraction
│   │   ├── extractors.ts   # PDF/DOCX/LinkedIn parsing
│   │   ├── llm-parser.ts   # AI-powered resume parsing
│   │   ├── template-engine.ts # HTML resume templates
│   │   ├── pdf-generator.ts # PDF creation and protection
│   │   └── share-verification.ts # Social sharing logic
│   └── types/              # TypeScript definitions
├── prisma/                 # Database schema and migrations
├── tests/                  # Test suites
│   └── e2e/               # End-to-end tests
├── scripts/               # Utility scripts
└── storage/              # Local file storage (development)
```

## Getting Started

### Prerequisites

- Node.js 18+ 
- PostgreSQL database
- Required API keys (see Environment Variables section)

### Installation

1. **Clone and install dependencies:**
   ```bash
   git clone <your-repo-url>
   cd fivedollarresume
   npm install
   ```

2. **Set up environment variables:**
   ```bash
   cp .env.example .env.local
   # Edit .env.local with your configuration
   ```

3. **Start PostgreSQL database:**
   ```bash
   docker run -d --name resume_builder_db \
     -e POSTGRES_DB=resume_builder \
     -e POSTGRES_USER=postgres \
     -e POSTGRES_PASSWORD=postgres \
     -p 5433:5432 postgres:15-alpine
   ```

4. **Set up database:**
   ```bash
   npm run db:migrate
   ```

5. **Start development server:**
   ```bash
   npm run dev
   ```

Visit http://localhost:3000 to see the application.

## Testing

The project includes comprehensive test coverage:

```bash
# Run all tests
npm run test:all

# Unit tests only
npm test

# Integration tests only
npm run test:integration

# End-to-end tests only
npm run test:e2e

# Watch mode for development
npm run test:watch

# Coverage report
npm run test:coverage
```

## Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run db:migrate` - Run database migrations
- `npm run db:studio` - Open Prisma Studio
- `npm run cleanup` - Clean up old files and data
- `npm run lint` - Run ESLint

## API Endpoints

### Core Flow
- `POST /api/upload` - Upload file or LinkedIn URL
- `POST /api/parse` - Parse uploaded content with AI
- `POST /api/edit` - Edit resume data
- `GET /api/preview/[resumeId]` - Get watermarked preview

### Social Sharing
- `POST /api/share/intent` - Generate share token and tweet URL
- `POST /api/share/verify` - Verify shared tweet for discount

### Payment Flow
- `POST /api/checkout` - Create Stripe checkout session
- `POST /api/stripe/webhook` - Handle payment webhooks
- `POST /api/build` - Generate final resume files
- `GET /api/download/[resumeId]/[format]` - Download final files

## Architecture Decisions

### Session Management
- JWT-based sessions stored in HTTP-only cookies
- No user accounts required for MVP
- Sessions expire after 24 hours of inactivity

### File Storage
- Abstracted storage layer supports S3, R2, or local files
- Automatic cleanup of expired files
- Copy-protected PDFs using browser restrictions + advisory PDF flags

### AI Integration
- Conservative parsing approach - never hallucinates data
- Automatic JSON repair for malformed LLM responses
- Bullet point optimization while preserving original intent

### Payment Security
- Server-side price validation
- Webhook signature verification
- Discount eligibility tracked in database

### Testing Strategy
- Unit tests for business logic
- Integration tests for API endpoints with mocked dependencies
- E2E tests for complete user workflows
- No trivial tests - only meaningful assertions

## Deployment

### Environment Setup
1. Set up PostgreSQL database
2. Configure S3/R2 bucket (or keep local storage)
3. Set up Stripe webhook endpoint
4. Configure all environment variables

### Production Build
```bash
npm run build
npm start
```

### Docker (Optional)
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

## Monitoring & Maintenance

- Run `npm run cleanup` daily to remove expired data
- Monitor Stripe webhooks for payment issues
- Check storage usage and clean up old files
- Review error logs for parsing failures

## Security Considerations

- All user input is sanitized and validated
- PDF copy protection (advisory level)
- Rate limiting on API endpoints
- CSRF protection via SameSite cookies
- XSS prevention through proper escaping

## Performance

- Optimized for serverless deployment
- Lazy loading of heavy dependencies
- Efficient database queries with proper indexing
- CDN-friendly static assets

## Troubleshooting

### Common Issues

1. **Database connection fails**: Check PostgreSQL is running and DATABASE_URL is correct
2. **File uploads fail**: Verify storage configuration and permissions
3. **AI parsing errors**: Check OpenAI API key and rate limits
4. **Payment webhooks fail**: Verify webhook endpoint and signature secret

### Development Tips

- Use `npm run db:studio` to inspect database
- Check `storage/` directory for uploaded files
- Use Stripe CLI for webhook testing
- Run tests before deployment

## Contributing

1. Fork the repository
2. Create a feature branch
3. Write tests for new functionality
4. Ensure all tests pass
5. Submit a pull request

## License

This project is proprietary software. All rights reserved.