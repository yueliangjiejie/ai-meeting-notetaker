// /pricing/ — the plans themselves: one live, two planned. The three cards sit
// side by side on the first screen (the free card is the actionable one: it
// walks to the tool), the yearly figures stay small print under the grid, then
// the comparison table and the questions. Nothing sells: no checkout anywhere
// while publicSalesAllowed is false — the paid cards carry a waitlist instead.

import { Faq, PlanCard, Plans, Section, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { PageCta, PageContent, PageSection } from "@/lib/content";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { TableFigure } from "./TableFigure";
import { WaitlistForm } from "./WaitlistForm";

type PlanItem = { title: string; body: string };

/** "Free — $0" / "Pro — $9/month, coming soon" → the card's name, figure, period. */
function planParts(item: PlanItem) {
  const [name, rest = ""] = item.title.split(" — ");
  const price = rest.startsWith("$") ? (rest.match(/^\$\d+/)?.[0] ?? "") : "";
  const period = rest.includes("/month") ? "/month" : undefined;
  const comingSoon = rest.includes("coming soon");
  return { name, price, period, comingSoon };
}

function PlanCards({ items, cta, strings }: { items: readonly PlanItem[]; cta?: PageCta; strings: UiStrings }) {
  const cards = items.filter((item) => !item.title.startsWith("Yearly option"));
  return (
    <Plans>
      {cards.map((item, index) => {
        const { name, price, period } = planParts(item);
        const free = price === "$0";
        return (
          <PlanCard
            key={name}
            name={name}
            price={price}
            period={period}
            featured={free}
          >
            <p>{inline(item.body)}</p>
            {free ? (
              cta ? <a className="ss-primary" href={cta.href}>{cta.label}</a> : null
            ) : (
              <WaitlistForm strings={strings} inputId={`waitlist-${name.toLowerCase()}`} />
            )}
          </PlanCard>
        );
      })}
    </Plans>
  );
}

function yearlyNote(items: readonly PlanItem[]) {
  const yearly = items.find((item) => item.title.startsWith("Yearly option"));
  if (!yearly) return null;
  return (
    <p className="hint ss-plan-note">
      <strong>{yearly.title.split(" — ")[0]}.</strong> {inline(yearly.body)}
    </p>
  );
}

function plansSection(section: PageSection, content: PageContent, strings: UiStrings) {
  const items = (section.items ?? []) as PlanItem[];
  return (
    <Section id={section.id} level={1} title={content.h1} lead={content.heroText} className="ss-page-title">
      {section.body ? <p>{inline(section.body)}</p> : null}
      <PlanCards items={items} cta={content.ctas?.[0]} strings={strings} />
      {yearlyNote(items)}
      <p className="hint">
        Recording a live meeting instead of working from a file? The{" "}
        <a href="/ai-recorder-note-taker/">recorder note taker</a> opens the same tool with capture first.
      </p>
    </Section>
  );
}

export function PricingPage({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  return (
    <>
      <SiteHeader route={route} config={config} />
      <main id="main">
        {content.sections.map((section) => {
          if (section.id === "plans") return plansSection(section, content, strings);
          if (section.id === "faq") {
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                {content.faq?.length ? <Faq items={content.faq} /> : null}
              </Section>
            );
          }
          return (
            <Section key={section.id} id={section.id} title={section.title} lead={inline(section.body)}>
              {section.table ? <TableFigure table={section.table} /> : null}
            </Section>
          );
        })}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
