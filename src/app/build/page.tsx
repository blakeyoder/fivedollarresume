'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ResumeJSON } from '@/types/resume'

export default function BuildPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const uploadId = searchParams.get('uploadId')
  
  const [resumeData, setResumeData] = useState<ResumeJSON | null>(null)
  const [resumeId, setResumeId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isParsing, setIsParsing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [showShareModal, setShowShareModal] = useState(false)
  const [shareData, setShareData] = useState<any>(null)
  const [discountEligible, setDiscountEligible] = useState(false)

  useEffect(() => {
    if (uploadId) {
      parseResume()
    } else {
      setError('No upload ID provided')
      setIsLoading(false)
    }
  }, [uploadId])

  const parseResume = async () => {
    try {
      setIsParsing(true)
      const response = await fetch('/api/parse', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ uploadId })
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to parse resume')
      }

      setResumeId(result.resumeId)
      setResumeData(result.resumeJson)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse resume')
    } finally {
      setIsParsing(false)
      setIsLoading(false)
    }
  }

  const saveResume = async (updatedData: ResumeJSON) => {
    if (!resumeId) return

    try {
      setIsSaving(true)
      const response = await fetch('/api/edit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          resumeId,
          patch: updatedData,
          fullReplace: true
        })
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to save resume')
      }

      setResumeData(result.resumeJson)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save resume')
    } finally {
      setIsSaving(false)
    }
  }

  const handleShare = async () => {
    try {
      const response = await fetch('/api/share/intent', {
        method: 'POST'
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to create share intent')
      }

      setShareData(result)
      setShowShareModal(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create share intent')
    }
  }

  const verifyShare = async (tweetUrl: string) => {
    if (!shareData) return

    try {
      const response = await fetch('/api/share/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          shareToken: shareData.shareToken,
          tweetUrl
        })
      })

      const result = await response.json()

      if (result.verified) {
        setDiscountEligible(true)
        setShowShareModal(false)
        alert('Great! You\'re now eligible for 50% off!')
      } else {
        throw new Error(result.error || 'Share verification failed')
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Share verification failed')
    }
  }

  const handleCheckout = async (priceType: 'FULL' | 'SHARE_DISCOUNT') => {
    if (!resumeId) return

    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          resumeId,
          priceType
        })
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to create checkout session')
      }

      // Redirect to Stripe Checkout
      window.location.href = result.checkoutUrl
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start checkout')
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  if (isParsing) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Parsing your resume with AI...</p>
        </div>
      </div>
    )
  }

  if (error || !resumeData) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="bg-red-50 border border-red-200 rounded-md p-6 max-w-md">
            <p className="text-red-600">{error || 'No resume data available'}</p>
            <button
              onClick={() => router.push('/')}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Start Over
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Edit Your Resume
          </h1>
          <p className="text-gray-600">
            Make any changes needed, then purchase to download your professional resume
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Editor Panel */}
          <div className="bg-white rounded-lg shadow-sm border p-6">
            <ResumeEditor 
              resumeData={resumeData}
              onSave={saveResume}
              isSaving={isSaving}
            />
          </div>

          {/* Preview Panel */}
          <div className="bg-white rounded-lg shadow-sm border p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Preview</h3>
              <span className="text-sm text-gray-500 bg-yellow-100 px-2 py-1 rounded">
                Watermarked Preview
              </span>
            </div>
            
            {resumeId && (
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <iframe
                  src={`/api/preview/${resumeId}`}
                  className="w-full h-96 border-0"
                  title="Resume Preview"
                />
              </div>
            )}

            {/* Purchase Options */}
            <div className="mt-6 space-y-4">
              <div className="border-t pt-4">
                <h4 className="font-medium text-gray-900 mb-3">Ready to download?</h4>
                
                {/* Share for Discount */}
                {!discountEligible && (
                  <button
                    onClick={handleShare}
                    className="w-full mb-3 px-4 py-2 border border-green-500 text-green-700 rounded-md hover:bg-green-50 transition-colors"
                  >
                    🐦 Share on X for 50% off ($2.50)
                  </button>
                )}

                {discountEligible && (
                  <button
                    onClick={() => handleCheckout('SHARE_DISCOUNT')}
                    className="w-full mb-3 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors"
                  >
                    💰 Buy for $2.50 (50% off!)
                  </button>
                )}

                <button
                  onClick={() => handleCheckout('FULL')}
                  className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
                >
                  Buy for $5.00
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Share Modal */}
      {showShareModal && shareData && (
        <ShareModal
          shareData={shareData}
          onVerify={verifyShare}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  )
}

// Resume Editor Component
function ResumeEditor({ 
  resumeData, 
  onSave, 
  isSaving 
}: { 
  resumeData: ResumeJSON
  onSave: (data: ResumeJSON) => void
  isSaving: boolean 
}) {
  const [editedData, setEditedData] = useState<ResumeJSON>(resumeData)

  const handleSave = () => {
    onSave(editedData)
  }

  return (
    <div className="space-y-6">
      {/* Basics Section */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-3">Contact Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <input
            type="text"
            placeholder="Full Name"
            value={editedData.basics.name}
            onChange={(e) => setEditedData({
              ...editedData,
              basics: { ...editedData.basics, name: e.target.value }
            })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <input
            type="text"
            placeholder="Professional Title"
            value={editedData.basics.headline || ''}
            onChange={(e) => setEditedData({
              ...editedData,
              basics: { ...editedData.basics, headline: e.target.value }
            })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <input
            type="email"
            placeholder="Email"
            value={editedData.basics.email || ''}
            onChange={(e) => setEditedData({
              ...editedData,
              basics: { ...editedData.basics, email: e.target.value }
            })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <input
            type="tel"
            placeholder="Phone"
            value={editedData.basics.phone || ''}
            onChange={(e) => setEditedData({
              ...editedData,
              basics: { ...editedData.basics, phone: e.target.value }
            })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Summary */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-3">Professional Summary</h3>
        <textarea
          placeholder="Brief summary of your professional experience"
          value={editedData.summary || ''}
          onChange={(e) => setEditedData({
            ...editedData,
            summary: e.target.value
          })}
          rows={4}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Skills */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-3">Skills</h3>
        <textarea
          placeholder="Enter skills separated by commas"
          value={editedData.skills?.join(', ') || ''}
          onChange={(e) => setEditedData({
            ...editedData,
            skills: e.target.value.split(',').map(s => s.trim()).filter(Boolean)
          })}
          rows={2}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Save Button */}
      <button
        onClick={handleSave}
        disabled={isSaving}
        className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
      >
        {isSaving ? 'Saving...' : 'Save Changes'}
      </button>
    </div>
  )
}

// Share Modal Component
function ShareModal({ 
  shareData, 
  onVerify, 
  onClose 
}: { 
  shareData: any
  onVerify: (tweetUrl: string) => void
  onClose: () => void 
}) {
  const [tweetUrl, setTweetUrl] = useState('')

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Share on X for 50% off!
        </h3>
        
        <p className="text-gray-600 mb-4">
          Share our resume builder on X to unlock 50% off your purchase.
        </p>
        
        <div className="mb-4">
          <a
            href={shareData.tweetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-block text-center px-4 py-2 bg-blue-400 text-white rounded-md hover:bg-blue-500 transition-colors"
          >
            🐦 Tweet Now
          </a>
        </div>
        
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            After tweeting, paste your tweet URL here:
          </label>
          <input
            type="url"
            placeholder="https://x.com/yourusername/status/..."
            value={tweetUrl}
            onChange={(e) => setTweetUrl(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        
        <div className="flex space-x-3">
          <button
            onClick={() => onVerify(tweetUrl)}
            disabled={!tweetUrl}
            className="flex-1 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50"
          >
            Verify & Get Discount
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}