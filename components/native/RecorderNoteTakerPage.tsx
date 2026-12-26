// /ai-recorder-note-taker/ — the record-first landing: the same console as the
// home page, opened in its record mode, then this page's copy in
// content/ai-recorder-note-taker.json's own order. Nothing sits above the tool
// but the headline; the page closes on its closing section, whose action walks
// the visitor back up to the recorder on this same page. Pricing stays one
// quiet link away below the FAQ.

import { Closing, Faq, HeroTool, Points, Section, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { PageSection } from "@/lib/content";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { MeetingTool } from "./MeetingTool";
import { TableFigure } from "./TableFigure";

function itemsOf(section: PageSection) {
  return section.items?.map((item) => ({ title: item.title, text: item.body })) ?? [];
}

function stepsOf(section: PageSection) {
  return section.steps?.map((step) => ({ title: step.title, text: step.body })) ?? [];
}

export function RecorderNoteTakerPage({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const closingCta = content.ctas?.[0];
  const closingSection = content.sections?.find((section) => section.id === "start-recording");
  return (
    <>
      <SiteHeader route={route} config={config} />
      <main id="main">
        <HeroTool title={content.h1} intro={content.heroText}>
          <MeetingTool strings={strings} initialMode="record" />
        </HeroTool>

        {content.sections.map((section) => {
          if (section.id === "start-recording") return null;
          const steps = stepsOf(section);
          const items = itemsOf(section);
          return (
            <Section key={section.id} id={section.id} title={section.title} lead={inline(section.body)}>
              {section.table ? <TableFigure table={section.table} /> : null}
              {steps.length ? <Points ordered items={steps} /> : null}
              {items.length ? <Points items={items} /> : null}
            </Section>
          );
        })}

        {content.faq?.length ? (
          <Section id="faq">
            <Faq items={content.faq} />
            <p className="hint">
              Related: <a href="/">AI Meeting Notetaker</a> ·{" "}
              <a href="/guides/transcribe-meeting-recording/">How to transcribe a meeting recording</a> ·{" "}
              <a href="/pricing/">Pricing</a>
            </p>
          </Section>
        ) : null}

        {closingSection ? (
          <Closing
            id={closingSection.id}
            title={closingSection.title}
            line={inline(closingSection.body)}
            action={
              closingCta ? (
                <a className="ss-primary" href={closingCta.href}>{closingCta.label}</a>
              ) : undefined
            }
          />
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
