// gmail.readonly is enough — we never modify mum's mailbox. Deduplication of
// already-processed receipts is handled by our own EmailReceipt.gmailMessageId
// uniqueness, not by writing a label back to Gmail.
//
// gmail.readonly is a "restricted" OAuth scope. Google's restricted-scope
// verification is skipped under the documented personal-use exception ("you are
// the only user of your app, or a few users, all known personally to you"):
// https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification
// The OAuth consent screen must be published to "In production" (not left in
// "Testing") — Testing-status refresh tokens expire after 7 days.
export const GMAIL_SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"];

export const GOOGLE_OAUTH = {
  authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenUrl: "https://oauth2.googleapis.com/token",
};
