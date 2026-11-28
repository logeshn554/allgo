export type IdentifierKind = 'phone' | 'email' | 'unknown';

const INDIAN_E164_REGEX = /^\+91[6-9]\d{9}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const PHONE_CHAR_REGEX = /^[+\d\s\-()]+$/;
const INDIAN_PINCODE_REGEX = /^[1-9]\d{5}$/;

export function detectIdentifierKind(raw: string): IdentifierKind {
  const trimmed = raw.trim();
  if (!trimmed) return 'unknown';

  if (trimmed.includes('@')) {
    return 'email';
  }

  if (trimmed.startsWith('+') || PHONE_CHAR_REGEX.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    if (trimmed.startsWith('+') || digits.length >= 3) {
      return 'phone';
    }
  }

  return 'unknown';
}

export function normalizePhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s\-()]/g, '');
  if (!cleaned) return null;

  let candidate = cleaned;
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    candidate = `+91${cleaned}`;
  } else if (/^0[6-9]\d{9}$/.test(cleaned)) {
    candidate = `+91${cleaned.slice(1)}`;
  } else if (/^91[6-9]\d{9}$/.test(cleaned)) {
    candidate = `+${cleaned}`;
  }

  return INDIAN_E164_REGEX.test(candidate) ? candidate : null;
}

export function normalizeEmail(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  return EMAIL_REGEX.test(trimmed) ? trimmed : null;
}

export function isValidIndianPincode(raw: string): boolean {
  return INDIAN_PINCODE_REGEX.test(raw.trim());
}

export function getIdentifierPlaceholder(methods: {
  phoneEnabled: boolean;
  emailEnabled: boolean;
}): string {
  if (methods.phoneEnabled && methods.emailEnabled) {
    return 'Enter email or phone number';
  }
  if (methods.emailEnabled) {
    return 'Enter email address';
  }
  if (methods.phoneEnabled) {
    return 'Enter phone number';
  }
  return 'Enter email or phone number';
}

export function getIdentifierActionLabel(
  kind: IdentifierKind,
  methods: {
    phoneOtp: boolean;
    emailPassword: boolean;
    emailOtp: boolean;
    phonePassword: boolean;
  },
): string {
  if (kind === 'phone') {
    if (methods.phonePassword) {
      return 'Continue with Phone';
    }
    if (methods.phoneOtp) {
      return 'Send Verification Code';
    }
  }
  if (kind === 'email') {
    if (methods.emailPassword) {
      return 'Continue with Email';
    }
    if (methods.emailOtp) {
      return 'Send Email Code';
    }
  }
  return 'Continue';
}
