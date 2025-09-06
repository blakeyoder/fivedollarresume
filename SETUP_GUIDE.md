# Complete Setup Guide

This guide will walk you through setting up the $5 Resume Builder from scratch, including all required external services.

## 🔑 Required Services & API Keys

You'll need to sign up for and configure the following services:

### 1. OpenAI (for AI resume parsing)
### 2. Stripe (for payments)  
### 3. AWS S3 or Cloudflare R2 (for file storage) - Optional, can use local storage

---

## 📝 Environment Variables

Copy the following into your `.env.local` file and fill in the required values:

```env
# Database
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/resume_builder"

# OpenAI (REQUIRED)
OPENAI_API_KEY="sk-proj-your-openai-api-key-here"

# Stripe (REQUIRED)
STRIPE_PUBLISHABLE_KEY="pk_test_your-stripe-publishable-key"
STRIPE_SECRET_KEY="sk_test_your-stripe-secret-key"
STRIPE_WEBHOOK_SECRET="whsec_your-webhook-secret"

# Stripe Price IDs (set these after creating products in Stripe)
STRIPE_PRICE_FULL="price_your-full-price-id"
STRIPE_PRICE_DISCOUNT="price_your-discount-price-id"

# Application Settings
NEXT_PUBLIC_BASE_URL="http://localhost:3000"
SESSION_SECRET="your-super-secret-session-key-at-least-32-characters-long-please"

# File Storage (OPTIONAL - leave blank to use local storage)
AWS_ACCESS_KEY_ID=""
AWS_SECRET_ACCESS_KEY=""
AWS_REGION="us-east-1"
AWS_BUCKET_NAME=""
AWS_ENDPOINT_URL=""  # Only needed for Cloudflare R2
```

---

## 🤖 OpenAI Setup

1. Go to [OpenAI Platform](https://platform.openai.com)
2. Sign up/login to your account
3. Navigate to API Keys section
4. Click "Create new secret key"
5. Copy the key (starts with `sk-proj-...`)
6. Add it to your `.env.local` as `OPENAI_API_KEY`

**Cost Estimate**: ~$0.01-0.05 per resume parsing (very cheap)

---

## 💳 Stripe Setup

### Step 1: Create Stripe Account
1. Go to [Stripe](https://stripe.com)
2. Sign up for an account
3. Complete business verification (can start in test mode)

### Step 2: Get API Keys
1. In Stripe Dashboard, go to Developers → API Keys
2. Copy the **Publishable key** (starts with `pk_test_...`) 
3. Copy the **Secret key** (starts with `sk_test_...`)
4. Add both to your `.env.local`

### Step 3: Create Products and Prices
1. In Stripe Dashboard, go to Products → Add Product
2. Create **Product 1:**
   - Name: "Professional Resume"  
   - Price: $5.00 USD
   - Type: One-time payment
   - Copy the Price ID (starts with `price_...`) → use for `STRIPE_PRICE_FULL`

3. Create **Product 2:**
   - Name: "Professional Resume (50% off)"
   - Price: $2.50 USD  
   - Type: One-time payment
   - Copy the Price ID → use for `STRIPE_PRICE_DISCOUNT`

### Step 4: Set Up Webhook
1. In Stripe Dashboard, go to Developers → Webhooks
2. Click "Add endpoint"
3. Endpoint URL: `https://yourdomain.com/api/stripe/webhook` (use ngrok for local testing)
4. Select events: `checkout.session.completed`
5. Copy the **Signing secret** (starts with `whsec_...`) → use for `STRIPE_WEBHOOK_SECRET`

**For local testing with webhooks:**
```bash
# Install Stripe CLI
brew install stripe/stripe-cli/stripe
# or curl -s https://packages.stripe.dev/api/security/keypair/stripe-cli-gpg/public | gpg --dearmor | sudo tee /usr/share/keyrings/stripe.gpg
# echo "deb [signed-by=/usr/share/keyrings/stripe.gpg] https://packages.stripe.dev/stripe-cli-debian-local stable main" | sudo tee -a /etc/apt/sources.list.d/stripe.list

# Login and forward webhooks to local server
stripe login
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

---

## ☁️ File Storage Setup (Optional)

You can skip this section and use local storage for development. For production, choose either AWS S3 or Cloudflare R2:

### Option A: AWS S3

1. **Create AWS Account** at [aws.amazon.com](https://aws.amazon.com)
2. **Create S3 Bucket:**
   - Go to S3 console
   - Create bucket with unique name (e.g., `resume-builder-files-yourname`)
   - Region: us-east-1 (or your preferred region)
   - Block public access: **Keep enabled** (we'll use signed URLs)
   
3. **Create IAM User:**
   - Go to IAM console → Users → Create user
   - Username: `resume-builder-app`
   - Attach policies directly → Create policy:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": [
           "s3:GetObject",
           "s3:PutObject",
           "s3:DeleteObject"
         ],
         "Resource": "arn:aws:s3:::your-bucket-name/*"
       }
     ]
   }
   ```
   - Create access key → Copy Access Key ID and Secret Access Key
   
4. **Update .env.local:**
   ```env
   AWS_ACCESS_KEY_ID="your-access-key-id"
   AWS_SECRET_ACCESS_KEY="your-secret-access-key"
   AWS_REGION="us-east-1"
   AWS_BUCKET_NAME="your-bucket-name"
   ```

### Option B: Cloudflare R2 (Cheaper than S3)

1. **Sign up at [Cloudflare](https://cloudflare.com)**
2. **Create R2 Bucket:**
   - Go to R2 Object Storage → Create bucket
   - Bucket name: `resume-builder-files`
   
3. **Create API Token:**
   - Go to R2 → Manage R2 API tokens → Create API token
   - Permissions: Object Read & Write
   - Copy Token, Access Key ID, and Secret Access Key
   
4. **Update .env.local:**
   ```env
   AWS_ACCESS_KEY_ID="your-r2-access-key-id"
   AWS_SECRET_ACCESS_KEY="your-r2-secret-access-key"  
   AWS_REGION="auto"
   AWS_BUCKET_NAME="resume-builder-files"
   AWS_ENDPOINT_URL="https://your-account-id.r2.cloudflarestorage.com"
   ```

**Cost Comparison:**
- **Local Storage**: Free (but files aren't persistent on serverless platforms)
- **AWS S3**: ~$0.02-0.05 per GB/month + requests
- **Cloudflare R2**: ~$0.015 per GB/month, 10 million requests free

---

## 🚀 Quick Start Commands

Once you have your environment variables set up:

```bash
# 1. Install dependencies
npm install

# 2. Start PostgreSQL (if using Docker)
docker run -d --name resume_builder_db \
  -e POSTGRES_DB=resume_builder \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -p 5433:5432 postgres:15-alpine

# 3. Set up database
npm run db:migrate

# 4. Start development server
npm run dev

# 5. Run tests to verify everything works
npm run test
```

---

## ✅ Testing Your Setup

### 1. Test Database Connection
```bash
npm run db:studio
# Should open Prisma Studio at http://localhost:5555
```

### 2. Test OpenAI Integration
Visit http://localhost:3000 and try uploading a test resume PDF. The AI parsing should work.

### 3. Test Stripe Integration
- Complete the resume builder flow
- Try to checkout (use Stripe test card: `4242 4242 4242 4242`)
- Verify webhook receives the payment confirmation

### 4. Test File Storage
- Upload a file and check that it's stored (either in `/storage` folder or your S3/R2 bucket)
- Try the preview functionality

---

## 🔧 Troubleshooting

### Common Issues:

**"Database connection failed"**
- Make sure PostgreSQL is running on port 5433
- Check DATABASE_URL format
- Try: `docker ps` to see if container is running

**"OpenAI API error"**
- Verify API key is correct and has credits
- Check rate limits (you get $5 free credit initially)

**"Stripe webhook failed"**  
- Make sure webhook endpoint is publicly accessible (use ngrok for local testing)
- Verify webhook secret matches
- Check that you've selected the correct events

**"File upload failed"**
- For local storage: Check that app can write to `/storage` directory
- For S3/R2: Verify credentials and bucket permissions
- Check file size limits (max 10MB)

**"Preview generation failed"**
- Puppeteer might need Chrome installation: `apt-get install -y chromium-browser`
- Or set `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true` and install Chrome manually

---

## 📊 Monitoring & Analytics

Once deployed, monitor these metrics:

1. **Stripe Dashboard**: Payment success rates, revenue
2. **OpenAI Usage**: API costs and rate limits  
3. **Storage Usage**: File storage costs and cleanup
4. **Error Rates**: Server errors, failed parsing attempts
5. **Conversion Funnel**: Upload → Parse → Edit → Purchase rates

---

## 🔐 Security Checklist

- [ ] All API keys stored in environment variables (not code)
- [ ] Webhook endpoints properly secured with signature verification
- [ ] File uploads validated and sanitized
- [ ] Rate limiting implemented on expensive endpoints
- [ ] HTTPS enabled in production
- [ ] Database access restricted
- [ ] Regular security updates applied

---

## 🚀 Deployment

### Recommended Platforms:

1. **Vercel** (easiest for Next.js)
2. **Railway** (good for apps with databases) 
3. **AWS/Google Cloud** (most scalable)
4. **DigitalOcean App Platform** (good middle ground)

### Environment Variables for Production:
- Update `NEXT_PUBLIC_BASE_URL` to your domain
- Use production Stripe keys (`pk_live_...`, `sk_live_...`)  
- Generate a secure `SESSION_SECRET` (use `openssl rand -base64 32`)
- Set up production database
- Configure proper webhook endpoint

---

## 💰 Cost Estimates (Monthly)

**For 100 resumes/month:**
- OpenAI API: ~$3-5
- Stripe fees: ~$15 (3% + 30¢ per transaction)
- Storage (S3/R2): ~$1-2  
- Database hosting: ~$5-20
- **Total: ~$25-45/month**

**Revenue potential:** 100 resumes × $5 = $500/month
**Net profit:** ~$450+/month at modest scale

The app pays for itself very quickly! 🎉

---

Need help? Check the troubleshooting section in README.md or create an issue in the repository.