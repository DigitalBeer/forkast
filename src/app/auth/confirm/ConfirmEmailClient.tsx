'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { ConfirmMessage } from './ConfirmMessage';

export function ConfirmEmailClient({ code, type }: { code: string; type?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    // A code can only be exchanged once (StrictMode runs effects twice in dev).
    if (startedRef.current) return;
    startedRef.current = true;

    createClient()
      .auth.exchangeCodeForSession(code)
      .then(({ error: exchangeError }) => {
        if (exchangeError) {
          // The PKCE verifier only exists in the browser that started the
          // sign-up, so links opened elsewhere (e.g. on a phone) fail.
          setError(
            /code verifier/i.test(exchangeError.message)
              ? 'Please open the confirmation link in the same browser you signed up in, or simply log in if your email is already confirmed.'
              : exchangeError.message,
          );
          return;
        }
        router.replace(type === 'signup' || type === 'email_change' ? '/onboarding' : '/');
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unknown error');
      });
  }, [code, type, router]);

  if (error) {
    return <ConfirmMessage title="Confirmation Failed" message={error} />;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        Confirming your email...
      </div>
    </div>
  );
}
