/** The two settings an OAuth target may name its own provider application with. */
export type ClientHalf = 'client_id' | 'client_secret'

/**
 * The half of an OAuth target's own client that is missing, or null. rclone
 * fills a lone secret up with its own client ID and sends a lone ID without a
 * secret, and the provider refuses either pair once the first token runs out.
 */
export function unpairedClient(backend: { needsToken?: boolean } | null | undefined, settings: Record<string, string>): ClientHalf | null {
  if (!backend?.needsToken) return null
  const id = (settings.client_id ?? '').trim() !== ''
  const secret = (settings.client_secret ?? '').trim() !== ''
  if (id === secret) return null
  return id ? 'client_secret' : 'client_id'
}
