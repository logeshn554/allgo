'use client';

import { Button, Chip } from '@heroui/react';
import { formatCurrency } from '@org/utils';

export interface SuperAppHeroHubProps {
  totalOrders: number;
  nearbyCount: number;
  onSelectService: (action: 'food' | 'grocery' | 'rides' | 'parcel' | 'bundle' | 'pitstop') => void;
}

const SERVICE_TILES: Array<{
  id: 'food' | 'grocery' | 'rides' | 'parcel' | 'bundle' | 'pitstop';
  title: string;
  subtitle: string;
  badge: string;
  accentClass: string;
}> = [
  {
    id: 'food',
    title: 'Food Delivery',
    subtitle: 'Restaurants & Home Chefs',
    badge: 'Swiggy/Zomato Style',
    accentClass: 'from-amber-500/15 to-orange-500/5 border-amber-500/30',
  },
  {
    id: 'grocery',
    title: 'Instant Grocery',
    subtitle: '10–20 Min Essentials',
    badge: 'Instamart Style',
    accentClass: 'from-emerald-500/15 to-teal-500/5 border-emerald-500/30',
  },
  {
    id: 'rides',
    title: 'Book a Ride',
    subtitle: 'Bike, Auto, Mini & Sedan',
    badge: 'Uber/Rapido Style',
    accentClass: 'from-sky-500/15 to-indigo-500/5 border-sky-500/30',
  },
  {
    id: 'parcel',
    title: 'Send Parcel',
    subtitle: '2W, 3W & Mini-Truck',
    badge: 'Porter Style',
    accentClass: 'from-violet-500/15 to-purple-500/5 border-violet-500/30',
  },
  {
    id: 'bundle',
    title: 'Food + Grocery',
    subtitle: '1 Rider · 1 Delivery Fee',
    badge: 'AllGo Innovation',
    accentClass: 'from-emerald-500/20 to-cyan-500/10 border-emerald-500/40',
  },
  {
    id: 'pitstop',
    title: 'Ride + Pit-Stop',
    subtitle: 'Grab Coffee/Store on Route',
    badge: '₹0 Delivery Fee',
    accentClass: 'from-rose-500/15 to-amber-500/10 border-rose-500/30',
  },
];

export function SuperAppHeroHub({
  totalOrders,
  nearbyCount,
  onSelectService,
}: SuperAppHeroHubProps) {
  const estimatedBundleSavings = Math.max(0, totalOrders) * 35;

  return (
    <div className="space-y-5">
      {/* Studio AI-Generated Super-App Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-border bg-surface shadow-surface">
        <img
          src="/images/hero-superapp.jpg"
          alt="AllGo unified food, grocery, parcel, and ride super-app"
          className="h-56 w-full object-cover sm:h-64"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/20" />
        <div className="absolute inset-0 flex flex-col justify-between p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-white backdrop-blur-md">
              ALLGO UNIFIED SUPER-APP
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-200 backdrop-blur-md">
              {nearbyCount} Active Stores Nearby
              {estimatedBundleSavings > 0
                ? ` · Est. Savings ${formatCurrency(estimatedBundleSavings)}`
                : ''}
            </span>
          </div>

          <div className="max-w-xl space-y-2">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              Food, 15-Min Grocery, Porter Parcels &amp; Instant Rides — One Live Map
            </h1>
            <p className="text-xs leading-relaxed text-white/80 sm:text-sm">
              Combine hot restaurant meals with daily groceries in one single-rider bundle, or book
              a ride directly with your arriving delivery partner.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" variant="primary" onPress={() => onSelectService('food')}>
                Order Food
              </Button>
              <Button size="sm" variant="secondary" onPress={() => onSelectService('parcel')}>
                Send Parcel
              </Button>
              <Button size="sm" variant="outline" onPress={() => onSelectService('rides')}>
                Book Ride
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 6-Vertical Designer Service Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {SERVICE_TILES.map((tile) => (
          <button
            key={tile.id}
            type="button"
            onClick={() => onSelectService(tile.id)}
            className={`group flex flex-col justify-between rounded-2xl border bg-gradient-to-br p-3.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${tile.accentClass}`}
          >
            <div className="space-y-1.5">
              <Chip size="sm" variant="soft" color="default" className="text-[10px]">
                {tile.badge}
              </Chip>
              <p className="text-sm font-semibold text-foreground">{tile.title}</p>
              <p className="text-[11px] leading-snug text-muted">{tile.subtitle}</p>
            </div>
            <span className="mt-3 text-[11px] font-semibold text-accent group-hover:underline">
              Explore →
            </span>
          </button>
        ))}
      </div>

      {/* Innovation Spotlight Banner (Food+Grocery Bundle & Delivery+Ride Combo) */}
      <div className="grid items-center gap-4 overflow-hidden rounded-3xl border border-border bg-surface p-4 shadow-surface md:grid-cols-12 md:p-5">
        <div className="overflow-hidden rounded-2xl md:col-span-5">
          <img
            src="/images/innovation-bundle-ride.jpg"
            alt="AllGo Food + Grocery Bundle and Delivery + Ride Handoff"
            className="h-44 w-full object-cover transition-transform duration-300 hover:scale-105"
          />
        </div>
        <div className="space-y-3 md:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <Chip size="sm" color="success" variant="soft">
              AllGo Signature Innovation
            </Chip>
            <Chip size="sm" color="accent" variant="soft">
              Save up to 40% on Fees
            </Chip>
          </div>
          <h2 className="text-lg font-bold text-foreground">
            Food + Grocery Single-Rider Bundle &amp; Delivery + Ride Handoff
          </h2>
          <p className="text-xs leading-relaxed text-muted sm:text-sm">
            Why pay two delivery fees or wait for another cab? Bundle your restaurant dinner with
            grocery essentials on one rider route — or tap <strong>Ride Handoff</strong> on an
            active delivery to travel with the same verified partner, or add a 3-minute{' '}
            <strong>Ride Pit-Stop</strong> for ₹0 delivery fee.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onPress={() => onSelectService('bundle')}>
              Start Food + Grocery Bundle
            </Button>
            <Button size="sm" variant="secondary" onPress={() => onSelectService('pitstop')}>
              Try Ride + Pit-Stop
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
