/**
 * Chat and voice at the card tables (Crazy Eights and the classic games).
 * The same frames ride each table's socket, beside its game messages.
 */

export type SocialClientMsg =
    | { t: 'chat'; text: string }
    | { t: 'voice-join' }

export type SocialServerMsg =
    | { t: 'chat'; id: string; userId: string; name: string; text: string }
    | { t: 'voice-token'; token: string }
    | { t: 'voice-off'; reason: 'unavailable' | 'failed' }
