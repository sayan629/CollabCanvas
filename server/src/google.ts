import { OAuth2Client } from 'google-auth-library'
export type GoogleIdentity = { sub: string; email: string; name: string; imageUrl?: string }
export interface GoogleVerifier { verify(credential: string): Promise<GoogleIdentity> }
export function validateGoogleClaims(p: { iss?: string; aud?: string; exp?: number; email_verified?: boolean; email?: string; sub?: string; name?: string; picture?: string } | undefined, audience: string): GoogleIdentity {
  if (!p || !['accounts.google.com','https://accounts.google.com'].includes(p.iss ?? '') ||
    p.aud !== audience || !p.exp || p.exp * 1000 <= Date.now() || !p.email_verified || !p.email || !p.sub)
    throw new Error('Invalid Google identity')
  return { sub: p.sub, email: p.email.trim().toLowerCase(), name: p.name || p.email, imageUrl: p.picture }
}
export function googleVerifier(audience: string): GoogleVerifier {
  const client = new OAuth2Client(audience)
  return { async verify(credential) {
    const ticket = await client.verifyIdToken({ idToken: credential, audience })
    const p = ticket.getPayload()
    return validateGoogleClaims(p, audience)
  } }
}
