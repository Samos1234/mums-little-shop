// Kept dependency-free (no prisma, no node imports) so middleware.ts (Edge runtime)
// can import just this constant without pulling in the Node-only Prisma/pg client.
export const SESSION_COOKIE = "mls_session";
