// /pricing/ — free today, Pro on the way. publicSalesAllowed is false, so
// there is no checkout and no buy control anywhere on the page; the waitlist
// form stores an email through the site's own Worker (the same D1 table as
// the contact form) and its status line states whether it was stored.

import { Container, Faq, Plans, PlanCard, Points, Section, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { PageSection, PageTable } from "@/lib/content";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { WaitlistForm } from "./WaitlistForm";

/** The copy's own comparison table, rendered straight, its check date stated once beside it. */
function PriceTable({ table }: { table: PageTable }) {
  return (
    <figure className="table-wrap">
      <table className="data">
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            {table.columns.map((column) => (
              <th key={column} scope="col">{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => (
            <tr key={row.recordKey ?? index}>
              {row.cells.map((cell, cellIndex) =>
                cellIndex === 0 ? (
                  <th key={cellIndex} scope="row">{cell}</th>
                ) : (
                  <td key={cellIndex}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {table.lastCheckedAt ? (
        <figcaption className="hint">
          Checked{" "}
          <time dateTime={table.lastCheckedAt}>
            {new Date(`${table.lastCheckedAt}T00:00:00Z`).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          </time>
        </figcaption>
      ) : null}
    </figure>
  );
}

function SectionBody({ section }: { section: PageSection }) {
  return (
    <>
      {section.body ? <p>{inline(section.body)}</p> : null}
      {section.items?.length ? (
        <Points items={section.items.map((item) => ({ title: item.title, text: item.body }))} />
      ) : null}
    </>
  );
}

export function PricingPage({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const primary = content.ctas.find((cta) => cta.primary) ?? content.ctas[0];
  const plansSection = content.sections.find((section) => section.id === "plans");
  const proItem = plansSection?.items?.[0];
  return (
    <>
      <SiteHeader route={route} config={config} />
      <main id="main">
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

        {content.sections.map((section) => {
          if (section.id === "plans" && plansSection) {
            return (
              <Section key={plansSection.id} id={plansSection.id} title={plansSection.title} lead={inline(plansSection.body)}>
                <Plans>
                  <PlanCard
                    name="Free"
                    price="$0"
                    featured
                    terms="Every feature that exists today is free"
                    action={
                      primary ? (
                        <a className="btn btn-primary" href={primary.href}>{primary.label}</a>
                      ) : undefined
                    }
                  />
                  <PlanCard name={proItem?.title ?? "Pro"} price="$15" period="/month">
                    {proItem ? <p className="plan-note">{inline(proItem.body)}</p> : null}
                    <WaitlistForm strings={strings} />
                  </PlanCard>
                </Plans>
                {section.table ? <PriceTable table={section.table} /> : null}
              </Section>
            );
          }
          if (section.id === "faq") {
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={inline(section.body)}>
                {content.faq?.length ? (
                  <Faq items={content.faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
                ) : null}
              </Section>
            );
          }
          return (
            <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
              <SectionBody section={section} />
            </Section>
          );
        })}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
