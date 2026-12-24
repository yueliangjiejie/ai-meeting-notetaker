// Legal pages (privacy, terms, cookies): the frozen copy carries the page.
// h1, the intro, then every section in the file's order — nothing composed,
// because the law's own words are the page.

import { Container, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "./registry";

const blocks = (text: string) =>
  text
    .split(/\n{2,}/)
    .filter((part) => part.trim())
    .map((part, index) => <p key={index}>{inline(part)}</p>);

export function LegalPage({ route, content, config }: NativeRouteProps) {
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
        <Container>
          <div className="legal-body">
            {content.sections.map((section) => (
              <section key={section.id} id={section.id}>
                <h2>{section.title}</h2>
                {blocks(section.body)}
                {section.items?.map((item) => (
                  <div key={item.title} className="legal-item">
                    <h3>{item.title}</h3>
                    {blocks(item.body)}
                  </div>
                ))}
              </section>
            ))}
          </div>
        </Container>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
