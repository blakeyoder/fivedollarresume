-- CreateEnum
CREATE TYPE "public"."UploadType" AS ENUM ('PDF', 'DOCX', 'LINKEDIN');

-- CreateEnum
CREATE TYPE "public"."UploadStatus" AS ENUM ('RECEIVED', 'PARSED', 'FAILED');

-- CreateEnum
CREATE TYPE "public"."PaymentStatus" AS ENUM ('INIT', 'PAID', 'CANCELED');

-- CreateEnum
CREATE TYPE "public"."PriceType" AS ENUM ('FULL', 'SHARE_DISCOUNT');

-- CreateEnum
CREATE TYPE "public"."ShareMethod" AS ENUM ('X_INTENT', 'URL_MANUAL');

-- CreateEnum
CREATE TYPE "public"."ShareStatus" AS ENUM ('PENDING', 'VERIFIED', 'FAILED');

-- CreateTable
CREATE TABLE "public"."sessions" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "country" TEXT NOT NULL DEFAULT 'US',
    "discountEligible" BOOLEAN NOT NULL DEFAULT false,
    "shareToken" TEXT,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."uploads" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "type" "public"."UploadType" NOT NULL,
    "sourceUrl" TEXT,
    "storageKey" TEXT NOT NULL,
    "status" "public"."UploadStatus" NOT NULL DEFAULT 'RECEIVED',
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "uploads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."resumes" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "uploadId" TEXT NOT NULL,
    "json" TEXT NOT NULL,
    "editPatch" TEXT,
    "templateId" TEXT NOT NULL DEFAULT 'default',
    "previewKey" TEXT,
    "finalPdfKey" TEXT,
    "finalTxtKey" TEXT,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resumes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."payments" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "stripeCheckoutId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" "public"."PaymentStatus" NOT NULL DEFAULT 'INIT',
    "priceType" "public"."PriceType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."share_verifications" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "method" "public"."ShareMethod" NOT NULL,
    "status" "public"."ShareStatus" NOT NULL DEFAULT 'PENDING',
    "tweetId" TEXT,
    "tweetUrl" TEXT,
    "evidence" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "share_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sessions_shareToken_key" ON "public"."sessions"("shareToken");

-- CreateIndex
CREATE UNIQUE INDEX "resumes_uploadId_key" ON "public"."resumes"("uploadId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_stripeCheckoutId_key" ON "public"."payments"("stripeCheckoutId");

-- AddForeignKey
ALTER TABLE "public"."uploads" ADD CONSTRAINT "uploads_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."resumes" ADD CONSTRAINT "resumes_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."resumes" ADD CONSTRAINT "resumes_uploadId_fkey" FOREIGN KEY ("uploadId") REFERENCES "public"."uploads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."payments" ADD CONSTRAINT "payments_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."share_verifications" ADD CONSTRAINT "share_verifications_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
