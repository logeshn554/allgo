'use client';

import type { ComponentProps } from 'react';
import NextLink from 'next/link';
import {
  Description,
  FieldError,
  InputGroup,
  Label,
  type Link,
  Separator,
  TextField,
} from '@heroui/react';
import { cn } from '../../utils';

export const DEFAULT_COUNTRY_ID = 'IN';
export const DEFAULT_DIAL_CODE = '+91';

export function combinePhoneNumber(_countryId: string, rawPhone: string): string {
  const cleaned = rawPhone.trim().replace(/[\s()-]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';
  return `${DEFAULT_DIAL_CODE}${digits}`;
}

export function isValidE164Phone(phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(phone);
}

export function splitInitialPhone(initialPhone?: string): {
  countryId: string;
  localNumber: string;
} {
  if (!initialPhone) {
    return { countryId: DEFAULT_COUNTRY_ID, localNumber: '' };
  }
  const cleaned = initialPhone.trim().replace(/[\s()-]/g, '');
  if (cleaned.startsWith(DEFAULT_DIAL_CODE)) {
    return {
      countryId: DEFAULT_COUNTRY_ID,
      localNumber: cleaned.slice(DEFAULT_DIAL_CODE.length),
    };
  }
  return { countryId: DEFAULT_COUNTRY_ID, localNumber: cleaned.replace(/^\+/, '') };
}

function IndiaFlagIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 18"
      className="h-3.5 w-5 shrink-0 rounded-sm ring-1 ring-border/70"
    >
      <rect width="24" height="6" y="0" fill="#FF9933" />
      <rect width="24" height="6" y="6" fill="#FFFFFF" />
      <rect width="24" height="6" y="12" fill="#138808" />
      <circle cx="12" cy="9" r="2.1" fill="none" stroke="#000080" strokeWidth="0.7" />
      <circle cx="12" cy="9" r="0.5" fill="#000080" />
    </svg>
  );
}

export interface AuthPhoneFieldProps {
  name?: string;
  label?: string;
  countryId?: string;
  onCountryChange?: (countryId: string) => void;
  phoneNumber: string;
  onPhoneChange: (phone: string) => void;
  placeholder?: string;
  description?: string;
  error?: string | null;
  isRequired?: boolean;
  isDisabled?: boolean;
  className?: string;
}

export function AuthPhoneField({
  name = 'phoneNumber',
  label = 'Mobile Number',
  phoneNumber,
  onPhoneChange,
  placeholder = 'Phone Number',
  description,
  error,
  isRequired = true,
  isDisabled = false,
  className,
}: AuthPhoneFieldProps) {
  return (
    <TextField
      name={name}
      value={phoneNumber}
      onChange={onPhoneChange}
      isRequired={isRequired}
      isDisabled={isDisabled}
      isInvalid={Boolean(error)}
      type="tel"
      className={cn('w-full', className)}
    >
      <Label>{label}</Label>
      <InputGroup className="w-full">
        <InputGroup.Prefix className="gap-2 pr-0 pl-3">
          <span className="inline-flex items-center gap-1.5" title="India (+91)">
            <IndiaFlagIcon />
            <span className="text-xs font-medium text-foreground tabular-nums">
              {DEFAULT_DIAL_CODE}
            </span>
          </span>
          <Separator orientation="vertical" className="my-auto h-5" />
        </InputGroup.Prefix>
        <InputGroup.Input
          className="pl-2.5"
          placeholder={placeholder}
          inputMode="tel"
          autoComplete="tel-national"
        />
      </InputGroup>
      {description ? <Description>{description}</Description> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}

type HeroLinkRender = NonNullable<ComponentProps<typeof Link>['render']>;

/**
 * Helper to create Next.js client-side navigation using HeroUI Link's render prop.
 */
export function renderNextLink(href: string): HeroLinkRender {
  return (props) => {
    const { ref: _ref, ...rest } = props as ComponentProps<'a'>;
    return <NextLink {...rest} href={href} />;
  };
}
