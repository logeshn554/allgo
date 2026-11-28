'use client';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  HugeiconsIcon,
  Separator,
} from '@allgo/ui';
import { Clock01Icon, Shield01Icon, ShoppingBag01Icon, Store01Icon } from '@allgo/ui/icons';
import Link from 'next/link';

export function CustomerFooter() {
  return (
    <footer className="mt-12 border-t border-border bg-background">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-6 border-b border-border pb-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <HugeiconsIcon icon={Clock01Icon} className="size-5" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Express Delivery</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Quick Mart groceries in 15 mins and hot meals delivered fresh.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <HugeiconsIcon icon={Store01Icon} className="size-5" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Verified Local Stores</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Neighborhood restaurants, supermarkets, and home kitchens.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <HugeiconsIcon icon={ShoppingBag01Icon} className="size-5" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Live Order &amp; Ride Tracking</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Real-time status updates, PIN-secured handover, and GST invoices.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <HugeiconsIcon icon={Shield01Icon} className="size-5" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Safe &amp; Transparent</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Upfront fares, multiple payment modes, and account device protection.
              </p>
            </div>
          </div>
        </div>

        <div className="py-6">
          <div className="mb-3 flex items-center gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Frequently Asked Questions
            </h4>
          </div>
          <Accordion className="bg-muted/20">
            <AccordionItem value="pin">
              <AccordionTrigger className="py-3 text-xs font-medium">
                How does PIN-secured delivery and ride handover work?
              </AccordionTrigger>
              <AccordionContent className="text-xs text-muted-foreground">
                Every active delivery order and ride includes a unique 4-digit PIN on your tracking
                screen. Share this PIN only when your partner arrives at your doorstep or pickup
                point.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="cart">
              <AccordionTrigger className="py-3 text-xs font-medium">
                Can I order from multiple stores in one cart?
              </AccordionTrigger>
              <AccordionContent className="text-xs text-muted-foreground">
                Each cart stays dedicated to one restaurant or store so your items arrive fresh and
                together. Adding from a different store prompts you before replacing your current
                cart.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="invoice">
              <AccordionTrigger className="py-3 text-xs font-medium">
                Where can I download GST invoices for my orders?
              </AccordionTrigger>
              <AccordionContent className="text-xs text-muted-foreground">
                Open any order inside <strong>My Orders</strong> and click{' '}
                <strong>Download GST Invoice</strong> or <strong>Print Receipt</strong>.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        <Separator />

        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
              A
            </span>
            <div>
              <span className="text-sm font-bold">AllGo</span>
              <p className="text-xs text-muted-foreground">
                Your everyday super-app for food, groceries, home kitchens &amp; city rides.
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <Link href="/" className="hover:text-foreground transition-colors">
              Discover Stores
            </Link>
            <Link href="/?vertical=FOOD" className="hover:text-foreground transition-colors">
              Restaurants
            </Link>
            <Link href="/?vertical=GROCERY" className="hover:text-foreground transition-colors">
              Quick Mart
            </Link>
            <Link href="/rides" className="hover:text-foreground transition-colors">
              AllGo Rides
            </Link>
            <Link href="/orders" className="hover:text-foreground transition-colors">
              My Orders
            </Link>
            <Link href="/checkout" className="hover:text-foreground transition-colors">
              Cart &amp; Checkout
            </Link>
            <Link href="/account" className="hover:text-foreground transition-colors">
              Account &amp; Security
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
