#!/usr/bin/env tsx

/**
 * Cleanup script to remove expired sessions, uploads, and storage files
 * Run this periodically to clean up old data and free up storage space
 */

import { PrismaClient } from '@prisma/client'
import { Storage } from '../src/lib/storage'
import fs from 'fs'
import path from 'path'

const prisma = new PrismaClient()
const storage = new Storage()

interface CleanupStats {
  expiredSessions: number
  expiredUploads: number
  expiredResumes: number
  expiredPayments: number
  storageFilesDeleted: number
  errors: string[]
}

async function cleanup(): Promise<CleanupStats> {
  const stats: CleanupStats = {
    expiredSessions: 0,
    expiredUploads: 0,
    expiredResumes: 0,
    expiredPayments: 0,
    storageFilesDeleted: 0,
    errors: []
  }

  console.log('🧹 Starting cleanup process...')

  try {
    // Define expiration dates
    const now = new Date()
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

    // 1. Clean up old uploads (older than 24 hours with failed status)
    console.log('🗑️  Cleaning up failed uploads older than 24 hours...')
    
    const failedUploads = await prisma.upload.findMany({
      where: {
        status: 'FAILED',
        createdAt: { lt: oneDayAgo }
      }
    })

    for (const upload of failedUploads) {
      try {
        // Delete storage file if it exists
        if (upload.storageKey) {
          await storage.deleteFile(upload.storageKey)
          stats.storageFilesDeleted++
        }
      } catch (error) {
        stats.errors.push(`Failed to delete storage file ${upload.storageKey}: ${error}`)
      }
    }

    // Delete failed upload records
    const deletedFailedUploads = await prisma.upload.deleteMany({
      where: {
        status: 'FAILED',
        createdAt: { lt: oneDayAgo }
      }
    })
    stats.expiredUploads = deletedFailedUploads.count

    // 2. Clean up old resumes without payments (older than 7 days)
    console.log('📄 Cleaning up unpaid resumes older than 7 days...')
    
    const unpaidResumes = await prisma.resume.findMany({
      where: {
        createdAt: { lt: sevenDaysAgo },
        session: {
          payments: {
            none: { status: 'PAID' }
          }
        }
      },
      include: {
        upload: true
      }
    })

    for (const resume of unpaidResumes) {
      try {
        // Delete associated storage files
        const filesToDelete = [
          resume.previewKey,
          resume.finalPdfKey,
          resume.finalTxtKey,
          resume.upload?.storageKey
        ].filter(Boolean)

        for (const fileKey of filesToDelete) {
          try {
            await storage.deleteFile(fileKey!)
            stats.storageFilesDeleted++
          } catch (error) {
            stats.errors.push(`Failed to delete storage file ${fileKey}: ${error}`)
          }
        }
      } catch (error) {
        stats.errors.push(`Failed to clean up resume ${resume.id}: ${error}`)
      }
    }

    // Delete unpaid resume records (cascades to uploads via foreign key)
    const deletedUnpaidResumes = await prisma.resume.deleteMany({
      where: {
        createdAt: { lt: sevenDaysAgo },
        session: {
          payments: {
            none: { status: 'PAID' }
          }
        }
      }
    })
    stats.expiredResumes = deletedUnpaidResumes.count

    // 3. Clean up old paid content (older than 30 days)
    console.log('💰 Cleaning up paid content older than 30 days...')
    
    const oldPaidResumes = await prisma.resume.findMany({
      where: {
        createdAt: { lt: thirtyDaysAgo },
        session: {
          payments: {
            some: { status: 'PAID' }
          }
        }
      }
    })

    for (const resume of oldPaidResumes) {
      try {
        // Keep the resume record but delete the final files to free up storage
        const filesToDelete = [resume.finalPdfKey, resume.finalTxtKey].filter(Boolean)

        for (const fileKey of filesToDelete) {
          try {
            await storage.deleteFile(fileKey!)
            stats.storageFilesDeleted++
          } catch (error) {
            stats.errors.push(`Failed to delete expired paid file ${fileKey}: ${error}`)
          }
        }

        // Clear the file keys but keep the resume record for analytics
        await prisma.resume.update({
          where: { id: resume.id },
          data: {
            finalPdfKey: null,
            finalTxtKey: null
          }
        })
      } catch (error) {
        stats.errors.push(`Failed to clean up paid resume ${resume.id}: ${error}`)
      }
    }

    // 4. Clean up old sessions with no activity (older than 30 days)
    console.log('👤 Cleaning up inactive sessions older than 30 days...')
    
    const inactiveSessions = await prisma.session.findMany({
      where: {
        lastSeenAt: { lt: thirtyDaysAgo },
        uploads: { none: {} }, // No uploads
        payments: { none: {} } // No payments
      }
    })

    const deletedSessions = await prisma.session.deleteMany({
      where: {
        lastSeenAt: { lt: thirtyDaysAgo },
        uploads: { none: {} },
        payments: { none: {} }
      }
    })
    stats.expiredSessions = deletedSessions.count

    // 5. Clean up orphaned storage files (development only)
    console.log('🗄️  Checking for orphaned storage files...')
    await cleanupOrphanedStorageFiles(stats)

    // 6. Clean up old payment records (keep for 1 year for accounting)
    console.log('💳 Cleaning up old payment records...')
    const oneYearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
    
    const deletedPayments = await prisma.payment.deleteMany({
      where: {
        createdAt: { lt: oneYearAgo },
        status: { not: 'PAID' } // Keep paid records for longer
      }
    })
    stats.expiredPayments = deletedPayments.count

    console.log('✅ Cleanup completed successfully!')
    
  } catch (error) {
    console.error('❌ Cleanup failed:', error)
    stats.errors.push(`General cleanup error: ${error}`)
  } finally {
    await prisma.$disconnect()
  }

  return stats
}

async function cleanupOrphanedStorageFiles(stats: CleanupStats) {
  try {
    // Only clean up local storage files in development
    const storagePath = path.join(process.cwd(), 'storage')
    
    if (!fs.existsSync(storagePath)) {
      return // No local storage directory
    }

    // Get all storage keys from database
    const [uploads, resumes] = await Promise.all([
      prisma.upload.findMany({ select: { storageKey: true } }),
      prisma.resume.findMany({ 
        select: { 
          previewKey: true, 
          finalPdfKey: true, 
          finalTxtKey: true 
        } 
      })
    ])

    const dbStorageKeys = new Set([
      ...uploads.map(u => u.storageKey),
      ...resumes.flatMap(r => [r.previewKey, r.finalPdfKey, r.finalTxtKey]).filter(Boolean)
    ])

    // Recursively find all files in storage directory
    function getAllFiles(dir: string, files: string[] = []): string[] {
      const entries = fs.readdirSync(dir)
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry)
        const stat = fs.statSync(fullPath)
        
        if (stat.isDirectory()) {
          getAllFiles(fullPath, files)
        } else {
          // Convert absolute path to storage key
          const storageKey = path.relative(storagePath, fullPath)
          files.push(storageKey)
        }
      }
      
      return files
    }

    const allStorageFiles = getAllFiles(storagePath)
    
    // Delete orphaned files
    for (const fileKey of allStorageFiles) {
      if (!dbStorageKeys.has(fileKey)) {
        try {
          const fullPath = path.join(storagePath, fileKey)
          fs.unlinkSync(fullPath)
          stats.storageFilesDeleted++
          console.log(`🗑️  Deleted orphaned file: ${fileKey}`)
        } catch (error) {
          stats.errors.push(`Failed to delete orphaned file ${fileKey}: ${error}`)
        }
      }
    }
  } catch (error) {
    stats.errors.push(`Orphaned file cleanup error: ${error}`)
  }
}

// Run cleanup if called directly
if (require.main === module) {
  cleanup()
    .then(stats => {
      console.log('\n📊 Cleanup Statistics:')
      console.log(`  Expired sessions: ${stats.expiredSessions}`)
      console.log(`  Expired uploads: ${stats.expiredUploads}`)
      console.log(`  Expired resumes: ${stats.expiredResumes}`)
      console.log(`  Expired payments: ${stats.expiredPayments}`)
      console.log(`  Storage files deleted: ${stats.storageFilesDeleted}`)
      console.log(`  Errors: ${stats.errors.length}`)
      
      if (stats.errors.length > 0) {
        console.log('\n❌ Errors encountered:')
        stats.errors.forEach(error => console.log(`  - ${error}`))
        process.exit(1)
      } else {
        console.log('\n🎉 Cleanup completed without errors!')
        process.exit(0)
      }
    })
    .catch(error => {
      console.error('💥 Cleanup script failed:', error)
      process.exit(1)
    })
}

export { cleanup }