'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays } from 'date-fns';
import { Copy, Check, Share2, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { queryKeys } from '@/lib/query-keys';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  mealPlanId: string;
}

interface Share {
  id: number;
  shareToken: string;
  shareUrl: string;
  includeDetails: boolean;
  includeShoppingList?: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export function ShareModal({ isOpen, onClose, mealPlanId }: ShareModalProps) {
  const [includeDetails, setIncludeDetails] = useState(false);
  const [includeShoppingList, setIncludeShoppingList] = useState(false);
  const [expiryOption, setExpiryOption] = useState<'never' | '7d' | '30d'>('never');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Fetch existing shares
  const { data: sharesData, isLoading } = useQuery<{ shares: Share[] }>({
    queryKey: queryKeys.mealPlans.shares(mealPlanId),
    queryFn: async () => {
      const response = await fetch(`/api/meal-plans/${mealPlanId}/shares`);
      if (!response.ok) throw new Error('Failed to fetch shares');
      return response.json();
    },
    enabled: isOpen && !!mealPlanId,
  });

  // Create new share
  const createShareMutation = useMutation({
    mutationFn: async (options: {
      includeDetails: boolean;
      includeShoppingList: boolean;
      expiresAt: string | null;
    }) => {
      const response = await fetch(`/api/meal-plans/${mealPlanId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options),
      });
      if (!response.ok) throw new Error('Failed to create share');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.mealPlans.shares(mealPlanId) });
    },
  });

  // Delete share
  const deleteShareMutation = useMutation({
    mutationFn: async (shareId: number) => {
      const response = await fetch(`/api/meal-plans/${mealPlanId}/shares/${shareId}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Failed to delete share');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.mealPlans.shares(mealPlanId) });
    },
  });

  const handleCreateShare = () => {
    const expiresAt =
      expiryOption === '7d'
        ? addDays(new Date(), 7).toISOString()
        : expiryOption === '30d'
          ? addDays(new Date(), 30).toISOString()
          : null;
    createShareMutation.mutate({ includeDetails, includeShoppingList, expiresAt });
  };

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 2000);
    } catch (error) {
      console.error('Failed to copy URL:', error);
    }
  };

  const handleDeleteShare = (shareId: number) => {
    if (confirm('Are you sure you want to revoke this share link?')) {
      deleteShareMutation.mutate(shareId);
    }
  };

  const shares = sharesData?.shares || [];

  // Radix dialog: focus trap, Escape to close, and proper dialog semantics
  // for screen readers (the old hand-built overlay had none of these).
  return (
    <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-md p-0 max-h-[85vh] flex flex-col gap-0">
        <DialogHeader className="p-6 border-b">
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <Share2 className="w-5 h-5 text-primary" aria-hidden="true" />
            Share Meal Plan
          </DialogTitle>
          <DialogDescription className="sr-only">
            Create or revoke links that let others view this meal plan.
          </DialogDescription>
        </DialogHeader>

        <div className="p-6 overflow-y-auto">
          {/* Create New Share */}
          <div className="mb-6">
            <h3 className="text-sm font-medium text-gray-900 mb-3">Create New Share Link</h3>
            
            <div className="mb-4 space-y-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeDetails}
                  onChange={(e) => setIncludeDetails(e.target.checked)}
                  className="rounded border-gray-300 text-primary focus:ring-primary"
                />
                <span className="text-sm text-gray-700">Include meal details (ingredients & instructions)</span>
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeShoppingList}
                  onChange={(e) => setIncludeShoppingList(e.target.checked)}
                  className="rounded border-gray-300 text-primary focus:ring-primary"
                />
                <span className="text-sm text-gray-700">Include shopping list</span>
              </label>

              <div>
                <label htmlFor="share-expiry" className="block text-xs font-medium text-gray-700 mb-1">
                  Link expiration
                </label>
                <select
                  id="share-expiry"
                  value={expiryOption}
                  onChange={(e) => setExpiryOption(e.target.value as 'never' | '7d' | '30d')}
                  className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm bg-white"
                  data-testid="share-expiry-select"
                >
                  <option value="never">Never expires</option>
                  <option value="7d">Expires in 7 days</option>
                  <option value="30d">Expires in 30 days</option>
                </select>
              </div>
            </div>

            <button
              onClick={handleCreateShare}
              disabled={createShareMutation.isPending}
              className="w-full px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {createShareMutation.isPending ? 'Creating...' : 'Generate Share Link'}
            </button>
          </div>

          {/* Existing Shares */}
          {isLoading ? (
            <div className="text-center py-4">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 mx-auto"></div>
            </div>
          ) : shares.length > 0 ? (
            <div>
              <h3 className="text-sm font-medium text-gray-900 mb-3">Active Share Links</h3>
              <div className="space-y-3">
                {shares.map((share) => (
                  <div key={share.id} className="border rounded-lg p-3">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-500 mb-1">
                          Created {new Date(share.createdAt).toLocaleDateString()}
                          {share.includeDetails && ' • Includes details'}
                          {share.includeShoppingList && ' • Includes shopping list'}
                          {share.expiresAt && ` • Expires ${new Date(share.expiresAt).toLocaleDateString()}`}
                        </p>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={share.shareUrl}
                            readOnly
                            className="flex-1 text-xs bg-gray-50 border border-gray-200 rounded px-2 py-1 font-mono"
                          />
                          <button
                            onClick={() => handleCopyUrl(share.shareUrl)}
                            className="flex items-center gap-1 px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded"
                          >
                            {copiedUrl === share.shareUrl ? (
                              <>
                                <Check className="w-3 h-3 text-green-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteShare(share.id)}
                        disabled={deleteShareMutation.isPending}
                        className="ml-2 p-1 text-gray-400 hover:text-red-600"
                        title="Revoke share"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-center py-4 text-gray-500 text-sm">
              No active share links. Create one above to get started.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
