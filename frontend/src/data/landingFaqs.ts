/**
 * The home page's questions, in the order they are shown.
 *
 * One list, three readers: LandingFAQ.vue renders it, and the build writes it
 * into index.html twice (vite.config.ts) - as the FAQPage JSON-LD and as plain
 * HTML for crawlers that do not run JavaScript. Structured data must match the
 * visible answers exactly, so the answers stay plain text.
 *
 * A question belongs here only when the guide above it (content/landingGuide.html)
 * does not already answer it.
 *
 * `webOnly` questions are left out of the store apps, where naming another
 * company's game or the other phone platform gets a build rejected.
 */
export const LANDING_FAQS: readonly { q: string; a: string; webOnly?: true }[] = [
  {
    webOnly: true,
    q: 'Can I play MercyDeck online for free?',
    a: 'Yes. MercyDeck costs nothing to play in your browser, with friends or against the computer.',
  },
  {
    q: 'How many players are supported?',
    a: 'Each game supports 2 to 20 players.',
  },
  {
    q: 'Does the game work on mobile?',
    a: 'Yes. It works on iPhone, Android, and desktop browsers, with a layout built for touch screens.',
  },
  {
    q: 'Does the game include Draw 6 and Draw 10?',
    a: 'Yes. Both Draw 6 and Draw 10 cards are included, along with the other brutal action cards.',
  },
  {
    q: 'Is stacking supported?',
    a: 'Yes. Draw cards stack onto each other, so a Draw 2 can build into a much larger penalty before someone finally picks up.',
  },
  {
    q: 'What is the 25-card Mercy Rule?',
    a: 'If a player\'s hand ever reaches 25 or more cards, that player is eliminated from the game. It is the "no mercy" twist that ends runaway hands.',
  },
]

export const APP_FAQS = LANDING_FAQS.filter((f) => !f.webOnly)
