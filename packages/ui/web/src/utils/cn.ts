import { twMerge } from 'tailwind-merge';

/**
 * Join conditional class names and resolve Tailwind CSS v4 utility conflicts.
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return twMerge(classes.filter(Boolean).join(' '));
}
