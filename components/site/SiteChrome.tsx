// components/site/SiteChrome.tsx — the site's own header and footer.
// Server components: they take the site's config as a prop (a client component
// never imports lib/site-config) and take every visible word from
// lib/ui-strings. The phone menu is a CSS-only <details>, so the chrome ships
// no script at all; SiteEvents mounts once here on every page.

"use client";

import { usePathname } from "next/navigation";
import { SiteEvents } from "@/components/SiteEvents";
import type { Route, SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

const join = (...names: Array<string | false | null | undefined>) => names.filter(Boolean).join(" ");

const normalize = (path: string) => (path.length > 1 && path.endsWith("/") ? path : `${path}/`);

function isActive(href: string, path: string): boolean {
  const target = normalize(href);
  const here = normalize(path);
  return target === here || (target !== "/" && here.startsWith(target));
}

type NavLink = { label: string; href: string };

function NavLinks({ links, path }: { links: readonly NavLink[]; path: string }) {
  return (
    <>
      {links.map((link) => (
        <a key={link.href} href={link.href} aria-current={isActive(link.href, path) ? "page" : undefined}>
          {link.label}
        </a>
      ))}
    </>
  );
}

/** The site's header: skip link, the brand, config.nav with aria-current, one CSS-only phone menu. */
export function SiteHeader({ route, config, className, currentPath }: { route: Route; config: SiteConfig; className?: string; currentPath?: string }) {
  const pathname = usePathname();
  const here = pathname ?? currentPath ?? route.path;
  const strings = uiStringsFor(config.language);
  const inNav = new Set(config.nav.map((link) => link.href));
  const rest = (config.footerGroups ?? []).flatMap((group) => group.links).filter((link) => !inNav.has(link.href));
  return (
    <>
      <a className="skip-link" href="#main">{strings.skipToContent}</a>
      <header className={join("chrome-header", className)} data-chrome="site">
        <div className="edge chrome-bar">
          <a className="brand" href="/">
            <img src={config.brandLogo ?? "/brand/logo.svg"} alt="" width={30} height={30} />
            <span className="brand-name">{config.brandName}</span>
          </a>
          <nav className="chrome-nav" aria-label={strings.navAria}>
            <NavLinks links={config.nav} path={here} />
          </nav>
          <div className="chrome-end" />
        </div>
        <details className="phone-menu">
          <summary className="menu-btn" aria-label={strings.menuLabel}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 6h14M3 10h14M3 14h14" /></svg>
          </summary>
          <nav aria-label={strings.navAria}>
            <NavLinks links={config.nav} path={here} />
            <NavLinks links={rest} path={here} />
          </nav>
        </details>
      </header>
    </>
  );
}

/** The site's footer: one column per config.footerGroups entry, then the small print. */
export function SiteFooter({ config, className }: { config: SiteConfig; className?: string }) {
  return (
    <footer className={join("chrome-footer", className)} data-chrome="site">
      <SiteEvents />
      <div className="edge">
        <div className="footer-grid">
          {(config.footerGroups ?? []).map((group) => (
            <div className="footer-group" key={group.title}>
              <h3 className="footer-head">{group.title}</h3>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="footer-note">
          <p>{config.footerNote}</p>
          <p>© {new Date().getFullYear()} {config.brandName}</p>
        </div>
      </div>
    </footer>
  );
}
