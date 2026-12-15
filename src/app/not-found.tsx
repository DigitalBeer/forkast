import Link from 'next/link';
import { PaperPage } from '@/components/layout/PaperPage';

export default function NotFound() {
  return (
    <PaperPage>
      <div className="max-w-lg mx-auto py-24 text-center space-y-4">
        <h1 className="text-4xl font-hand font-bold text-forkast-ink">
          Page not found
        </h1>
        <p className="font-serif text-muted-foreground">
          We couldn&apos;t find the page you were looking for.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-block px-4 py-2 bg-primary text-primary-foreground font-serif font-medium rounded-md hover:bg-primary/90 transition-colors"
          >
            Back to Forkast
          </Link>
        </div>
      </div>
    </PaperPage>
  );
}
