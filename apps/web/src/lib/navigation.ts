import { routes } from './routes';
import { nav } from './strings';

/**
 * Main site sections, shared by the header nav and the footer sitemap.
 * Lives outside Nav.tsx because that is a client module — a server component
 * (Footer) importing a plain value from it would get a client reference.
 */
export const mainNavItems = [
  { href: routes.exhibitions, label: nav.exhibitions, emoji: '👀' },
  { href: routes.valueGenerator, label: nav.valueGenerator, emoji: '🔮' },
  { href: routes.methodicalMaterials, label: nav.methodicalMaterials, emoji: '📚' },
  { href: routes.aboutPlatform, label: nav.aboutPlatform, emoji: '👻' },
  { href: routes.contact, label: nav.contact, emoji: '🤹' },
] as const;
