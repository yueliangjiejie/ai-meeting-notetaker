// / — the tool is the page: one headline line, the console, then the page's
// copy in content/home.json's own order. Nothing sits above the tool but the
// headline; the answer section's comparison table renders straight below it,
// and the last section walks the visitor back to the console.

import { Closing, Faq, HeroTool, Points, Section, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { PageSection } from "@/lib/content";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { MeetingTool } from "./MeetingTool";
import { TableFigure } from "./TableFigure";
import { PipelineFigure, PrivacyFlowFigure, HandoffFigure, KeyFigure } from "./FlowFigure";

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
          if (section.id === "start") {
            return (
              <Closing
                key={section.id}
                id={section.id}
                title={section.title}
                line={inline(section.body)}
                action={
                  <>
                    {closingCta ? (
                      <a className="ss-primary" href="#transcriber">{closingCta.label}</a>
                    ) : null}
                    <a className="ss-secondary" href="/ai-recorder-note-taker/">
                      {config.routes.find((candidate) => candidate.path === "/ai-recorder-note-taker/")?.navLabel ??
                        "Recorder Note Taker"}
                    </a>
                  </>
                }
              />
            );
          }
          if (section.id === "faq") {
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                {content.faq?.length ? <Faq items={content.faq.slice(0, 3)} /> : null}
                {content.faq?.length ? <KeyFigure /> : null}
                {content.faq && content.faq.length > 3 ? <Faq items={content.faq.slice(3)} /> : null}
              </Section>
            );
          }
          const steps = stepsOf(section);
          const items = itemsOf(section);
          const figure =
            section.id === "how-it-works" && steps.length ? (
              <PipelineFigure steps={steps} />
            ) : section.id === "privacy" ? (
              <PrivacyFlowFigure />
            ) : section.id === "limits" ? (
              <HandoffFigure />
            ) : null;
          return (
            <Section key={section.id} id={section.id} title={section.title} lead={inline(section.body)}>
              {figure}
              {section.table ? <TableFigure table={section.table} /> : null}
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
