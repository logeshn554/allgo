import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  HugeiconsIcon,
} from '@allgo/ui';
import { Store01Icon } from '@allgo/ui/icons';
import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/25 p-6">
      <Empty className="max-w-md border bg-background">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <HugeiconsIcon icon={Store01Icon} />
          </EmptyMedia>
          <EmptyTitle>404 — Page Not Found</EmptyTitle>
          <EmptyDescription>
            The store, order, or page you&apos;re looking for could not be found or has moved.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button nativeButton={false} render={<Link href="/" />}>
            Back to AllGo Storefront
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}
