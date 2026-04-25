export interface PiiResult {
  hasPii: boolean;
  types: string[]; // ["phone", "email", "card"]
  masked: string;
}

// FIX(review): strict phone regex → permissive regex catching spaces, dashes, no-plus, and local formats
const PHONE_REGEX = /\+?998[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g;
const LOCAL_PHONE_REGEX = /\b\d{2}[\s-]\d{3}[\s-]\d{2}[\s-]\d{2}\b/g;
const EMAIL_REGEX = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
const CARD_REGEX = /\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}/g;

export function detectPii(text: string): PiiResult {
  const types: string[] = [];
  let masked = text;

  // Detect phone (international and local formats)
  if (PHONE_REGEX.test(text) || LOCAL_PHONE_REGEX.test(text)) {
    types.push("phone");
  }
  PHONE_REGEX.lastIndex = 0;
  LOCAL_PHONE_REGEX.lastIndex = 0;

  // Detect email
  if (EMAIL_REGEX.test(text)) {
    types.push("email");
  }
  EMAIL_REGEX.lastIndex = 0;

  // Detect card
  if (CARD_REGEX.test(text)) {
    types.push("card");
  }
  CARD_REGEX.lastIndex = 0;

  // Mask in order: card first (so digit sequences don't partially match phone),
  // then phone, then email
  masked = masked.replace(CARD_REGEX, "[CARD]");
  masked = masked.replace(PHONE_REGEX, "[PHONE]");
  masked = masked.replace(LOCAL_PHONE_REGEX, "[PHONE]");
  masked = masked.replace(EMAIL_REGEX, "[EMAIL]");

  return {
    hasPii: types.length > 0,
    types,
    masked,
  };
}
