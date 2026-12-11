import { google, gmail_v1 } from "googleapis";
import { GMAIL_SCOPES } from "./config";

function buildOAuthClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REDIRECT_URI not set");
  }
  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export function buildGoogleAuthUrl(): string {
  const client = buildOAuthClient();
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent", // forces a refresh_token to be issued even on a repeat consent
    scope: GMAIL_SCOPES,
  });
}

export async function exchangeGoogleCode(code: string) {
  const client = buildOAuthClient();
  const { tokens } = await client.getToken(code);
  return tokens;
}

async function getAuthedClient(refreshToken: string) {
  const client = buildOAuthClient();
  client.setCredentials({ refresh_token: refreshToken });
  await client.getAccessToken(); // mints a fresh access token from the refresh token
  return client;
}

export type GmailMessageSummary = {
  id: string;
  internalDate: string;
  subject: string;
  bodyText: string;
};

/** Lists message IDs under the configured label, newest first. */
export async function listReceiptMessageIds(refreshToken: string, labelName: string): Promise<string[]> {
  const auth = await getAuthedClient(refreshToken);
  const gmail = google.gmail({ version: "v1", auth });

  const labels = await gmail.users.labels.list({ userId: "me" });
  const label = labels.data.labels?.find((l) => l.name?.toLowerCase() === labelName.toLowerCase());
  if (!label?.id) {
    throw new Error(`Gmail label "${labelName}" not found — check it exists and matches GMAIL_RECEIPT_LABEL exactly`);
  }

  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const res = await gmail.users.messages.list({
      userId: "me",
      labelIds: [label.id],
      maxResults: 100,
      pageToken,
    });
    for (const m of res.data.messages ?? []) {
      if (m.id) ids.push(m.id);
    }
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);

  return ids;
}

function decodeBody(part: gmail_v1.Schema$MessagePart): string {
  const data = part.body?.data;
  if (data) {
    return Buffer.from(data, "base64url").toString("utf8");
  }
  return "";
}

function extractText(payload: gmail_v1.Schema$MessagePart): string {
  // Prefer text/plain, fall back to text/html (callers strip tags), walking nested multipart bodies.
  const queue: gmail_v1.Schema$MessagePart[] = [payload];
  let plain = "";
  let html = "";
  while (queue.length) {
    const part = queue.shift();
    if (!part) continue;
    if (part.mimeType === "text/plain") plain += decodeBody(part);
    else if (part.mimeType === "text/html") html += decodeBody(part);
    if (part.parts) queue.push(...part.parts);
  }
  if (plain.trim()) return plain;
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

export async function fetchReceiptMessage(refreshToken: string, messageId: string): Promise<GmailMessageSummary> {
  const auth = await getAuthedClient(refreshToken);
  const gmail = google.gmail({ version: "v1", auth });
  const res = await gmail.users.messages.get({ userId: "me", id: messageId, format: "full" });
  const data = res.data;
  const subject = data.payload?.headers?.find((h) => h.name?.toLowerCase() === "subject")?.value ?? "";
  const bodyText = data.payload ? extractText(data.payload) : "";

  return {
    id: messageId,
    internalDate: data.internalDate ?? String(Date.now()),
    subject,
    bodyText,
  };
}
