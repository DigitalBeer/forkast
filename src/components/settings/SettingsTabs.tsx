'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { User, UtensilsCrossed, CreditCard } from 'lucide-react';

const SETTINGS_TABS = [
  { href: '/profile', label: 'Profile & Preferences', icon: User },
  { href: '/account/staples', label: 'Pantry Staples', icon: UtensilsCrossed },
  { href: '/account', label: 'Plan & Billing', icon: CreditCard },
] as const;

/**
 * Shared navigation tabs linking the unified settings pages
 * (/profile, /account/staples, /account).
 */
export function SettingsTabs() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Settings"
      className="flex flex-wrap gap-2 border-b border-gray-200 pb-3 mb-6"
    >
      {SETTINGS_TABS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
            }`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
