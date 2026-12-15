'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';
import Link from 'next/link';
import { PaperPage } from '@/components/layout/PaperPage';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <PaperPage>
      <div className="max-w-lg mx-auto py-24 text-center space-y-4">
        <h1 className="text-4xl font-hand font-bold text-forkast-ink">
          Something went wrong
        </h1>
        <p className="font-serif text-muted-foreground">
          An unexpected error occurred while loading this page.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="px-4 py-2 bg-primary text-primary-foreground font-serif font-medium rounded-md hover:bg-primary/90 transition-colors"
          >
            Try again
          </button>
          <Link
            href="/"
            className="px-4 py-2 border border-border font-serif rounded-md hover:bg-muted transition-colors"
          >
            Go home
          </Link>
        </div>
      </div>
    </PaperPage>
  );
}
