'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { User, LogIn, Menu, X } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { createClient } from '@/lib/supabase/client';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const SIGNED_IN_LINKS = [
  { href: '/', label: 'Dashboard' },
  { href: '/plan', label: 'This Week' },
  { href: '/planner', label: 'Build a Plan' },
  { href: '/meal-plans/history', label: 'Saved Plans' },
  { href: '/meals', label: 'Meals' },
  { href: '/meals/new', label: 'New Meal' },
];

const SIGNED_OUT_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/pricing', label: 'Pricing' },
];

const ACCOUNT_LINKS = [
  { href: '/profile', label: 'Profile & preferences', testId: 'profile-link' },
  { href: '/account', label: 'Plan & billing', testId: 'account-link' },
  { href: '/account/staples', label: 'Pantry staples', testId: 'manage-staples-link' },
];

const linkClass = (active: boolean) =>
  'px-3 py-1 rounded text-sm whitespace-nowrap transition-colors font-serif ' +
  (active
    ? 'bg-cookbook-terracotta/10 text-cookbook-terracotta font-medium underline decoration-wavy underline-offset-4 decoration-[1px]'
    : 'text-muted-foreground hover:bg-muted hover:text-foreground');

export function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const logout = useAuthStore(s => s.logout);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close the phone menu whenever the route changes.
  useEffect(() => setMobileOpen(false), [pathname]);

  const links = user ? SIGNED_IN_LINKS : SIGNED_OUT_LINKS;

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname?.startsWith(href + '/');
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    queryClient.clear();
    logout();
    router.push('/login');
  };

  return (
    <nav className="sticky top-0 z-30 bg-cookbook-cream/95 backdrop-blur border-b border-border print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2">
        <Link
          href="/"
          className="font-hand font-bold text-cookbook-terracotta text-2xl leading-none"
        >
          Forkast
        </Link>

        {/* Desktop links */}
        <div className="hidden md:flex items-center gap-2">
          {links.map(l => (
            <Link key={l.href} href={l.href} className={linkClass(isActive(l.href))}>
              {l.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="p-2 rounded-full hover:bg-muted transition-colors"
                  aria-label="Profile menu"
                  data-testid="profile-menu-button"
                >
                  <User className="w-5 h-5 text-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {ACCOUNT_LINKS.map(l => (
                  <DropdownMenuItem key={l.href} asChild>
                    <Link href={l.href} className="cursor-pointer" data-testid={l.testId}>
                      {l.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="cursor-pointer text-red-600 focus:text-red-600"
                  data-testid="logout-button"
                >
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Link
                href="/login"
                className="flex items-center gap-1 px-3 py-1 rounded-md text-sm whitespace-nowrap transition-colors text-foreground hover:bg-muted"
                data-testid="login-link"
              >
                <LogIn className="w-4 h-4" />
                Log in
              </Link>
              <Link
                href="/signup"
                className="hidden sm:inline-flex px-3 py-1 rounded-md text-sm whitespace-nowrap bg-primary text-primary-foreground hover:bg-primary/90"
              >
                Sign up
              </Link>
            </>
          )}

          {/* Phone menu button */}
          <button
            type="button"
            className="md:hidden p-2 rounded hover:bg-muted"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            onClick={() => setMobileOpen(open => !open)}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div id="mobile-nav" className="md:hidden border-t border-border bg-cookbook-cream px-4 py-2">
          <div className="flex flex-col">
            {links.map(l => (
              <Link
                key={l.href}
                href={l.href}
                className={`${linkClass(isActive(l.href))} py-2`}
              >
                {l.label}
              </Link>
            ))}
            {!user && (
              <Link href="/signup" className={`${linkClass(false)} py-2`}>
                Sign up
              </Link>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
