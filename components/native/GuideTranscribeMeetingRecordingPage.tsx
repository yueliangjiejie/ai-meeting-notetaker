// /guides/transcribe-meeting-recording/ — the transcription walkthrough. The
// frozen copy in content/guides-transcribe-meeting-recording.json carries the
// page: h1 and short answer, then every section in the file's order, rendered
// with the same kit as the other content pages. The copy's markdown (links,
// **bold**, *italic*, `code`, "- " lists, blank-line paragraphs) is rendered
// as that markup, never shown raw.

import type { ReactNode } from "react";

import { Container, Faq, Points, Section, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "./registry";

/** Link targets copy may carry: site-relative, http(s), mailto; anything else stays plain text. */
const SAFE_HREF = /^(?:[/#?]|https?:\/\/|mailto:)/i;

const RICH_TOKEN = /(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g;

/** One string of copy as the markup it wrote: links, bold, italic and code spans live. */
function rich(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(RICH_TOKEN)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const token = match[0];
    const key = `t${match.index}`;
    if (token.startsWith("**")) parts.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith("`")) parts.push(<code key={key}>{token.slice(1, -1)}</code>);
    else if (token.startsWith("*")) parts.push(<em key={key}>{token.slice(1, -1)}</em>);
    else {
      const link = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      parts.push(link && SAFE_HREF.test(link[2]) ? <a key={key} href={link[2]}>{link[1]}</a> : link?.[1] ?? token);
    }
    last = match.index + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** A blank-line-separated block of copy: paragraphs, or a list when every line is a "- " bullet. */
function blocks(text: string): ReactNode {
  return text
    .split(/\n{2,}/)
    .filter((block) => block.trim())
    .map((block, index) => {
      const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
      if (lines.length && lines.every((line) => line.startsWith("- "))) {
        return <ul key={index}>{lines.map((line, li) => <li key={li}>{rich(line.slice(2))}</li>)}</ul>;
      }
      return <p key={index}>{rich(block)}</p>;
    });
}

/** One copy item as its own subsection: label, then its paragraphs and lists. */
function Item({ title, body }: { title: string; body: string }) {
  return (
    <div className="legal-item">
      <h3>{title}</h3>
      {blocks(body)}
    </div>
  );
}

function sectionChildren(section: PageSection): ReactNode {
  const items = section.items ?? [];
  if (!items.length) return null;
  // An item whose copy holds several blocks (the transcript turns, the
  // extracted action list) needs real paragraphs and lists; those sections
  // render their items as subsections. Plain one-block items take Points.
  if (items.every((item) => !item.body.includes("\n\n"))) {
    return <Points items={items.map((item) => ({ title: item.title, text: rich(item.body) }))} />;
  }
  return items.map((item) => <Item key={item.title} title={item.title} body={item.body} />);
}

export function GuideTranscribeMeetingRecordingPage({ route, content, config }: NativeRouteProps) {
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
                  <a key={cta.href} className={cta === primary ? "btn btn-primary" : "btn btn-ghost"} href={cta.href}>
                    {cta.label}
                  </a>
                ))}
              </div>
            ) : null}
          </Container>
          {content.sections.map((section) => (
            <Section key={section.id} id={section.id} title={section.title} lead={inline(section.body)}>
              {sectionChildren(section)}
            </Section>
          ))}
          {content.faq?.length ? (
            <Section id="faq">
              <Faq items={content.faq} />
              <p className="hint">
                Related: <a href="/ai-recorder-note-taker/">AI recorder and note taker</a> ·{" "}
                <a href="/circleback-alternative/">Circleback alternative</a>
              </p>
            </Section>
          ) : null}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
