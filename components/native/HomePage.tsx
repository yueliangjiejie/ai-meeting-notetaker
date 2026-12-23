// / — the tool is the page: one headline line, the console, then the page's
// copy in content/home.json's own order. Nothing sits above the tool but the
// headline; the intro lands below it (HeroTool's intro slot), and the last
// section walks the visitor back to the console.

import { Closing, Faq, HeroTool, Points, Section, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { PageSection } from "@/lib/content";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { MeetingTool } from "./MeetingTool";

const rhythmFigure = (
  <figure className="rhythm-figure">
    <img
      src="/images/meeting-rhythm.png"
      alt="Alternating amber and mint bars on a dark ground, sketching the shape of a speaker-labeled transcript"
      width={720}
      height={240}
      loading="lazy"
    />
    <figcaption>A transcript keeps the meeting&apos;s rhythm: speaker turns as labelled bands, one after another.</figcaption>
  </figure>
);

function itemsOf(section: PageSection) {
  return section.items?.map((item) => ({ title: item.title, text: item.body })) ?? [];
}

function stepsOf(section: PageSection) {
  return section.steps?.map((step) => ({ title: step.title, text: step.body })) ?? [];
}

export function HomePage({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const closingCta = content.ctas?.[0];
  return (
    <>
      <SiteHeader route={route} config={config} />
      <main id="main">
        <HeroTool title={content.h1} intro={content.heroText}>
          <MeetingTool strings={strings} />
        </HeroTool>

        {content.sections.map((section) => {
          if (section.id === "get-started") {
            return (
              <Closing
                key={section.id}
                id={section.id}
                title={section.title}
                line={inline(section.body)}
                action={
                  closingCta ? (
                    <a className="btn btn-primary" href="#transcriber">{closingCta.label}</a>
                  ) : undefined
                }
              />
            );
          }
          if (section.id === "faq") {
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                {content.faq?.length ? <Faq items={content.faq} /> : null}
              </Section>
            );
          }
          if (section.id === "notes") {
            const items = itemsOf(section);
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body} aside={rhythmFigure}>
                {items.length ? <Points items={items} /> : null}
              </Section>
            );
          }
          const steps = stepsOf(section);
          const items = itemsOf(section);
          return (
            <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
              {steps.length ? <Points ordered items={steps} /> : null}
              {items.length ? <Points items={items} /> : null}
            </Section>
          );
        })}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
