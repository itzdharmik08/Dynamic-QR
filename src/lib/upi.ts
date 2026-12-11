export interface UPIPaymentDetails {
  receiverName: string;
  upiId: string;
  amount: string;
  currency: 'INR';
  note: string;
}

export interface UPIValidationErrors {
  receiverName?: string;
  upiId?: string;
  amount?: string;
  note?: string;
}

export interface ValidatedUPIPayment {
  receiverName: string;
  upiId: string;
  amountNumeric: number;
  amountFormatted: string;
  currency: 'INR';
  note: string;
  upiUri: string;
}

export const PRESET_AMOUNTS = [50, 100, 200, 500, 1000] as const;

export const SUPPORTED_UPI_APPS = [
  { name: 'Google Pay', short: 'GPay' },
  { name: 'PhonePe', short: 'PhonePe' },
  { name: 'Paytm', short: 'Paytm' },
  { name: 'BHIM', short: 'BHIM' },
] as const;

/**
 * Removes ASCII control characters (code points 0x00-0x1F and 0x7F).
 */
function stripControlChars(value: string): string {
  let result = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if ((code >= 0x20 && code !== 0x7f)) {
      result += value[i];
    }
  }
  return result;
}

/**
 * Strips control characters, collapses repeated whitespace, and enforces a max length.
 */
export function sanitizeUpiText(value: string, maxLength: number): string {
  if (!value) return '';
  return stripControlChars(value)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validates an Indian UPI VPA (Virtual Payment Address) like "username@okaxis".
 */
export function validateUpiId(rawUpiId: string): {
  valid: boolean;
  sanitized: string;
  error?: string;
} {
  const sanitized = stripControlChars(rawUpiId).replace(/\s+/g, '').trim();

  if (!sanitized) {
    return { valid: false, sanitized, error: 'UPI ID is required.' };
  }

  // Standard VPA format: local-part@psp-handle
  const vpaRegex = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;
  if (!vpaRegex.test(sanitized)) {
    return {
      valid: false,
      sanitized,
      error: 'Enter a valid UPI ID (e.g., username@okaxis or name@ybl).',
    };
  }

  const [localPart, domainPart] = sanitized.split('@');
  if (
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    domainPart.endsWith('.') ||
    domainPart.includes('..')
  ) {
    return {
      valid: false,
      sanitized,
      error: 'UPI ID contains invalid dot placement.',
    };
  }

  return { valid: true, sanitized };
}

/**
 * Validates the payment amount (> ₹0, up to 2 decimal places).
 */
export function validatePaymentAmount(rawAmount: string): {
  valid: boolean;
  numericValue: number;
  formattedValue: string;
  error?: string;
} {
  const trimmed = rawAmount.trim();

  if (!trimmed) {
    return {
      valid: false,
      numericValue: 0,
      formattedValue: '',
      error: 'Payment amount is required.',
    };
  }

  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(trimmed)) {
    return {
      valid: false,
      numericValue: 0,
      formattedValue: '',
      error: 'Enter a valid positive amount with up to 2 decimal places.',
    };
  }

  const numericValue = Number(trimmed);
  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return {
      valid: false,
      numericValue: 0,
      formattedValue: '',
      error: 'Amount must be greater than ₹0.',
    };
  }

  return {
    valid: true,
    numericValue,
    formattedValue: numericValue.toFixed(2),
  };
}

/**
 * Validates and sanitizes all UPI payment form fields and returns a standard UPI deep link.
 */
export function validateAndBuildUpiPayment(
  input: UPIPaymentDetails
): { valid: true; data: ValidatedUPIPayment } | { valid: false; errors: UPIValidationErrors } {
  const errors: UPIValidationErrors = {};

  const receiverName = sanitizeUpiText(input.receiverName, 80);
  if (!receiverName) {
    errors.receiverName = 'Receiver name is required.';
  }

  const upiCheck = validateUpiId(input.upiId);
  if (!upiCheck.valid) {
    errors.upiId = upiCheck.error;
  }

  const amountCheck = validatePaymentAmount(input.amount);
  if (!amountCheck.valid) {
    errors.amount = amountCheck.error;
  }

  const note = sanitizeUpiText(input.note, 80);

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  const upiUri = buildUpiPaymentUri({
    upiId: upiCheck.sanitized,
    receiverName,
    amount: amountCheck.formattedValue,
    currency: 'INR',
    note,
  });

  return {
    valid: true,
    data: {
      receiverName,
      upiId: upiCheck.sanitized,
      amountNumeric: amountCheck.numericValue,
      amountFormatted: amountCheck.formattedValue,
      currency: 'INR',
      note,
      upiUri,
    },
  };
}

/**
 * Builds a properly percent-encoded UPI deep link:
 * upi://pay?pa=UPI_ID&pn=RECEIVER_NAME&am=AMOUNT&cu=INR&tn=PAYMENT_NOTE
 *
 * Uses encodeURIComponent instead of URLSearchParams so spaces are encoded as %20
 * rather than '+', ensuring broad compatibility across Android and iOS UPI apps.
 */
export function buildUpiPaymentUri(params: {
  upiId: string;
  receiverName: string;
  amount: string;
  currency?: 'INR';
  note?: string;
}): string {
  const queryParts = [
    `pa=${encodeURIComponent(params.upiId)}`,
    `pn=${encodeURIComponent(params.receiverName)}`,
    `am=${encodeURIComponent(params.amount)}`,
    `cu=${encodeURIComponent(params.currency || 'INR')}`,
  ];

  if (params.note && params.note.trim() !== '') {
    queryParts.push(`tn=${encodeURIComponent(params.note.trim())}`);
  }

  return `upi://pay?${queryParts.join('&')}`;
}

/**
 * Formats an INR amount using Indian numbering grouping (e.g. ₹1,000 or ₹1,250.50).
 */
export function formatInrDisplay(amount: number): string {
  const hasFraction = Math.round((amount % 1) * 100) !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}
