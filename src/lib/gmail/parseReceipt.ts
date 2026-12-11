// Best-effort parser for Australia Post / MyPost Business purchase receipt emails.
//
// There's no sample receipt to test against while building this, so treat these
// patterns as a starting point: once real receipts start arriving, check the
// `EmailReceipt` rows with parseStatus FAILED/UNMATCHED (and their `rawSnippet`)
// and tighten the patterns below. The cost is deliberately only extracted from a
// clearly-labelled total — a bare "biggest number in the email" guess risks
// picking up an unrelated figure, which would violate "never fabricate financial
// information". When extraction fails, the order's postage cost can still be
// entered manually on its order page.

export type ParsedReceipt = {
  cost: number | null;
  trackingNumber: string | null;
  failureReason: string | null;
};

const TOTAL_PATTERNS = [
  /total\s*paid[^\d$]{0,20}\$?\s*([0-9]+\.[0-9]{2})/i,
  /amount\s*charged[^\d$]{0,20}\$?\s*([0-9]+\.[0-9]{2})/i,
  /order\s*total[^\d$]{0,20}\$?\s*([0-9]+\.[0-9]{2})/i,
  /^total[^\d$]{0,20}\$?\s*([0-9]+\.[0-9]{2})/im,
];

const TRACKING_PATTERNS = [
  /(?:tracking|consignment|article)\s*(?:number|no\.?|id)?\s*[:\-]?\s*([A-Z0-9]{8,25})/i,
];

export function parseAusPostReceipt(bodyText: string): ParsedReceipt {
  let cost: number | null = null;
  for (const pattern of TOTAL_PATTERNS) {
    const match = bodyText.match(pattern);
    if (match) {
      cost = Number(match[1]);
      break;
    }
  }

  let trackingNumber: string | null = null;
  for (const pattern of TRACKING_PATTERNS) {
    const match = bodyText.match(pattern);
    if (match) {
      trackingNumber = match[1].toUpperCase();
      break;
    }
  }

  let failureReason: string | null = null;
  if (cost === null && trackingNumber === null) {
    failureReason = "Couldn't find a total amount or tracking number in the email";
  } else if (cost === null) {
    failureReason = "Found a tracking number but no clearly-labelled total amount";
  } else if (trackingNumber === null) {
    failureReason = "Found a total amount but no tracking number — can't match it to an order";
  }

  return { cost, trackingNumber, failureReason };
}
