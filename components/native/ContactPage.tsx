// /contact/ — the form is the page's console. It posts to the site's own
// Worker (/api/_site/contact), which stores the message in the site's D1
// database; the status line under the button states whether it was stored.
// The copy's sections follow in the file's order.

import { Container, Points, Section, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { ContactForm } from "./ContactForm";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

export function ContactPage({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const primary = content.ctas.find((cta) => cta.primary) ?? content.ctas[0];
  return (
    <>
      <SiteHeader route={route} config={config} />
      <main id="main">
        <article>
        <Container className="page-head">
          <h1>{content.h1}</h1>
          <p className="lead">{inline(content.heroText)}</p>
          {content.ctas.length ? (
            <div className="cta-row">
              {content.ctas.map((cta) => (
                <a
                  key={cta.href}
                  className={cta === primary ? "btn btn-primary" : "btn btn-ghost"}
                  href={cta.href}
                >
                  {cta.label}
                </a>
              ))}
            </div>
          ) : null}
        </Container>

        <Container className="contact-console">
          <ContactForm strings={strings} />
        </Container>

        {content.sections.map((section) => (
          <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
            {section.items?.length ? (
              <Points items={section.items.map((item) => ({ title: item.title, text: item.body }))} />
            ) : null}
          </Section>
        ))}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
