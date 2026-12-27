import { Container } from '../Container/Container';
import { Link } from '../Link/Link';
import { RichText } from '../RichText/RichText';
import { SanityImage } from '../SanityImage/SanityImage';
import { Title } from '../Typography/Typography';
import type {
  SETTINGS_QUERYResult,
  CONTACT_QUERYResult,
} from '@/sanity/types.generated';
import { footer, nav, site } from '@/lib/strings';
import { routes } from '@/lib/routes';
import { mainNavItems } from '@/lib/navigation';
import styles from './Footer.module.css';

type FooterProps = {
  settings: SETTINGS_QUERYResult;
  contact: CONTACT_QUERYResult;
};

type PartnerLogo = NonNullable<SETTINGS_QUERYResult>['partnerLogos'] extends
  | Array<infer T>
  | null
  ? T
  : never;

/**
 * Rendered image resolution (for a sharp srcset) — the visible size is capped
 * by the fixed `.logoBox` in CSS, which centers each logo via object-fit so
 * logos cropped tightly to their own artwork still sit at a consistent size.
 */
const LOGO_HEIGHT = 64;

function PartnerLogos({ logos }: { logos: PartnerLogo[] }) {
  if (logos.length === 0) return null;

  return (
    <ul className={styles.logos}>
      {logos.map((logo) => {
        const dims = logo.asset?.metadata?.dimensions;
        const aspect = dims?.width && dims?.height ? dims.width / dims.height : 160 / 50;
        const width = Math.round(LOGO_HEIGHT * aspect);

        const image = (
          <span className={styles.logoBox}>
            <SanityImage
              value={logo}
              width={width}
              height={LOGO_HEIGHT}
              className={styles.logo}
              alt={logo.alt ?? logo.name ?? ''}
              noPlaceholder
            />
          </span>
        );
        return (
          <li key={logo._key}>
            {logo.url ? (
              <a href={logo.url} target="_blank" rel="noopener noreferrer">
                {image}
              </a>
            ) : (
              image
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Footer({ settings, contact }: FooterProps) {
  const social = settings?.socialLinks ?? [];
  const donateLink = settings?.donateLink;
  const museumPartnerLogos = settings?.partnerLogos ?? [];
  const valuesPartnerLogos = settings?.valuesPartnerLogos ?? [];

  const hasMuseumPartners = Boolean(settings?.partners) || museumPartnerLogos.length > 0;
  const hasValuesPartners =
    Boolean(settings?.valuesPartnersText) || valuesPartnerLogos.length > 0;
  const hasContact = Boolean(contact?.phone || contact?.email || contact?.address);

  return (
    <footer className={styles.footer}>
      <Container>
        <div className={`${styles.top} reveal`}>
          <div className={styles.brand}>
            <Link href={routes.home} className={styles.brandLink} aria-label={nav.homeAriaLabel}>
              <span aria-hidden="true" className={styles.brandLogo} />
            </Link>
            <p className={styles.tagline}>{site.description}</p>

            {social.length > 0 && (
              <div className={styles.socialBlock}>
                <Title as="h2" className={styles.colHeading}>
                  {footer.social}
                </Title>
                <ul className={styles.social}>
                  {social.map((item) => (
                    <li key={item._key}>
                      <a
                        href={item.url ?? '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.socialLink}
                        aria-label={item.name ?? undefined}
                      >
                        <SanityImage
                          value={item.icon}
                          width={24}
                          height={24}
                          alt=""
                          noPlaceholder
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <nav className={styles.sitemap} aria-label={footer.navAriaLabel}>
            <Title as="h2" className={styles.colHeading}>
              {footer.navigation}
            </Title>
            <ul className={styles.linkList}>
              {mainNavItems.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className={styles.navLink}>
                    {item.label}
                  </Link>
                </li>
              ))}
              {donateLink?.href && (
                <li>
                  <Link
                    href={donateLink.href}
                    target={donateLink.newTab === false ? '_self' : undefined}
                    className={styles.navLink}
                  >
                    {donateLink.label || nav.donateFallback}
                  </Link>
                </li>
              )}
            </ul>
          </nav>

          {/* Contact + administrative info — sourced from the Contact page */}
          {hasContact && (
            <div className={styles.contact}>
              <Title as="h2" className={styles.colHeading}>
                {footer.contact}
              </Title>
              <div className={styles.colBody}>
                {contact?.phone && (
                  <p>
                    <Link href={`tel:${contact.phone}`}>{contact.phone}</Link>
                  </p>
                )}
                {contact?.email && (
                  <p>
                    <Link href={`mailto:${contact.email}`}>{contact.email}</Link>
                  </p>
                )}
                <RichText value={contact?.address} />
              </div>
            </div>
          )}

          {contact?.administrativeInfo && (
            <div className={styles.admin}>
              <Title as="h2" className={styles.colHeading}>
                {footer.administrative}
              </Title>
              <div className={styles.colBody}>
                <RichText value={contact.administrativeInfo} />
              </div>
            </div>
          )}
        </div>

        {(hasValuesPartners || hasMuseumPartners) && (
          <div className={`${styles.partners} reveal`}>
            {/* Partners — Generátor hodnôt */}
            {hasValuesPartners && (
              <section className={styles.partnerPanel}>
                <Title as="h2" className={styles.colHeading}>
                  {footer.valuesPartners}
                </Title>
                <RichText value={settings?.valuesPartnersText} />
                <PartnerLogos logos={valuesPartnerLogos} />
              </section>
            )}

            {/* Partners — Múzeum hodnôt */}
            {hasMuseumPartners && (
              <section className={styles.partnerPanel}>
                <Title as="h2" className={styles.colHeading}>
                  {footer.partners}
                </Title>
                <RichText value={settings?.partners} />
                <PartnerLogos logos={museumPartnerLogos} />
              </section>
            )}
          </div>
        )}

        <div className={styles.bottom}>
          <p>
            © {new Date().getFullYear()} {footer.copyright}
          </p>
          <p>
            {footer.creditLead}{' '}
            <Link href={footer.creditUrl}>{footer.creditName}</Link>
          </p>
        </div>
      </Container>
    </footer>
  );
}
