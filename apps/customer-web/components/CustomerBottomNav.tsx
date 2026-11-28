'use client';

import { useCustomerSession } from '@/components/CustomerSessionContext';
import { HugeiconsIcon } from '@allgo/ui';
import { Home01Icon, Motorbike01Icon, PackageIcon, Search01Icon, UserIcon } from '@allgo/ui/icons';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense } from 'react';

function CustomerBottomNavInner() {
  const pathname = usePathname();
  const session = useCustomerSession();
  const isSignedIn = Boolean(session?.user?.id);

  const navItems = [
    {
      href: '/',
      label: 'Food & Mart',
      icon: Home01Icon,
      isActive: pathname === '/' || pathname.startsWith('/store'),
      isRides: false,
    },
    {
      href: '/search',
      label: 'Search',
      icon: Search01Icon,
      isActive: pathname.startsWith('/search'),
      isRides: false,
    },
    {
      href: '/rides',
      label: 'Rides',
      icon: Motorbike01Icon,
      isActive: pathname.startsWith('/rides'),
      isRides: true,
    },
    {
      href: '/orders',
      label: 'Orders',
      icon: PackageIcon,
      isActive: pathname.startsWith('/orders'),
      isRides: false,
    },
    {
      href: isSignedIn ? '/account' : '/login',
      label: isSignedIn ? 'Account' : 'Sign In',
      icon: UserIcon,
      isActive: pathname.startsWith('/account'),
      isRides: false,
    },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_12px_rgba(0,0,0,0.06)] md:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1">
        {navItems.map((item) => {
          const activeClass = item.isRides
            ? item.isActive
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-muted-foreground hover:text-foreground'
            : item.isActive
              ? 'text-primary'
              : 'text-muted-foreground hover:text-foreground';

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium transition-colors ${activeClass}`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  item.isActive
                    ? item.isRides
                      ? 'bg-amber-500 text-slate-950 shadow-2xs'
                      : 'bg-primary/12 text-primary'
                    : ''
                }`}
              >
                <HugeiconsIcon
                  icon={item.icon}
                  className="size-4.5"
                  strokeWidth={item.isActive ? 2.2 : 1.8}
                />
              </span>
              <span
                className={`truncate max-w-full px-0.5 ${item.isActive ? 'font-semibold' : ''}`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function CustomerBottomNav() {
  return (
    <Suspense fallback={null}>
      <CustomerBottomNavInner />
    </Suspense>
  );
}
