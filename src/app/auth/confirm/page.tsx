import { ConfirmEmailClient } from './ConfirmEmailClient';
import { ConfirmMessage } from './ConfirmMessage';

/**
 * Landing page for Supabase email-confirmation links (?code=...&type=...).
 *
 * The code exchange runs in the browser (ConfirmEmailClient): a Server
 * Component cannot set the session cookies in Next 14, and the PKCE code
 * verifier lives in the browser that started the sign-up anyway.
 */
export default function AuthConfirmPage({
  searchParams,
}: {
  searchParams: { code?: string; type?: string };
}) {
  if (!searchParams.code) {
    return (
      <ConfirmMessage
        title="Invalid Link"
        message="The confirmation code is missing or expired."
      />
    );
  }

  return <ConfirmEmailClient code={searchParams.code} type={searchParams.type} />;
}
