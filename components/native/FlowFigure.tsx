// Code-drawn SVG diagrams for two long home-page sections. "How it works"
// previews its own four steps as a numbered pipeline; "Your audio never
// leaves your browser" shows where the data goes — the browser lane against
// the site's server. Drawn as inline SVG from the site's own tokens, no
// images: the figures repeat only what the copy around them already states,
// and the adjacent lists carry the full step text.

type Step = { title: string };

// Wrap a step title onto at most two short lines so it fits its pipeline box.
function wrapLabel(title: string): string[] {
  const words = title.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > 16 && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const BOX_W = 170;
const BOX_GAP = 199;

export function PipelineFigure({ steps }: { steps: Step[] }) {
  return (
    <figure className="flow-figure" data-flow="pipeline">
      <svg
        className="flow-svg"
        viewBox={`0 0 ${6 + BOX_GAP * (steps.length - 1) + BOX_W + 6} 92`}
        role="img"
        aria-label={`How it works: ${steps
          .map((step, index) => `${index + 1}. ${step.title}`)
          .join(", then ")}.`}
      >
        <defs>
          <marker
            id="flow-arrow-end"
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="4"
            orient="auto"
          >
            <path d="M0,0 L8,4 L0,8 Z" className="flow-arrow-head" />
          </marker>
        </defs>
        {steps.map((step, index) => {
          const x = 6 + index * BOX_GAP;
          const lines = wrapLabel(step.title);
          return (
            <g key={step.title}>
              <rect x={x} y={16} width={BOX_W} height={60} rx={10} className="flow-pipe-box" />
              <circle cx={x + 26} cy={46} r={13} className="flow-pipe-badge" />
              <text
                x={x + 26}
                y={46}
                dy="0.35em"
                textAnchor="middle"
                className="flow-pipe-badge-text"
              >
                {index + 1}
              </text>
              {lines.map((lineText, lineIndex) => (
                <text
                  key={lineText}
                  x={x + 46}
                  y={46 + (lineIndex - (lines.length - 1) / 2) * 16}
                  dy="0.35em"
                  className="flow-pipe-label"
                >
                  {lineText}
                </text>
              ))}
              {index < steps.length - 1 ? (
                <line
                  x1={x + BOX_W + 4}
                  y1={46}
                  x2={x + BOX_GAP - 9}
                  y2={46}
                  className="flow-arrow"
                  markerEnd="url(#flow-arrow-end)"
                />
              ) : null}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

// The limits section's handoff: transcript to a copied prompt to the ChatGPT
// page that opens with it — drawn as the copy-and-paste path it is, not an
// app integration. Same pipeline boxes, no step numbers.
export function HandoffFigure() {
  const nodes = ["Your transcript", "A prompt you copy", "ChatGPT opens with it"];
  return (
    <figure className="flow-figure" data-flow="handoff">
      <svg
        className="flow-svg"
        viewBox={`0 0 ${6 + BOX_GAP * (nodes.length - 1) + BOX_W + 6} 60`}
        role="img"
        aria-label="No native ChatGPT app: your transcript becomes a prompt you copy, and ChatGPT opens with it — not an official integration."
      >
        <defs>
          <marker
            id="flow-arrow-chain"
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="4"
            orient="auto"
          >
            <path d="M0,0 L8,4 L0,8 Z" className="flow-arrow-head" />
          </marker>
        </defs>
        {nodes.map((node, index) => {
          const x = 6 + index * BOX_GAP;
          const lines = wrapLabel(node);
          return (
            <g key={node}>
              <rect x={x} y={6} width={BOX_W} height={48} rx={10} className="flow-pipe-box" />
              {lines.map((lineText, lineIndex) => (
                <text
                  key={lineText}
                  x={x + BOX_W / 2}
                  y={30 + (lineIndex - (lines.length - 1) / 2) * 16}
                  dy="0.35em"
                  textAnchor="middle"
                  className="flow-pipe-label"
                >
                  {lineText}
                </text>
              ))}
              {index < nodes.length - 1 ? (
                <line
                  x1={x + BOX_W + 4}
                  y1={30}
                  x2={x + BOX_GAP - 9}
                  y2={30}
                  className="flow-arrow"
                  markerEnd="url(#flow-arrow-chain)"
                />
              ) : null}
            </g>
          );
        })}
      </svg>
      <figcaption className="hint">A copy-and-paste handoff, not an official integration.</figcaption>
    </figure>
  );
}

export function PrivacyFlowFigure() {
  return (
    <figure className="flow-figure" data-flow="privacy">
      <svg
        className="flow-svg"
        viewBox="0 0 782 248"
        role="img"
        aria-label="Your browser: your meeting audio, then transcription on your device, then transcript, summary and action items. The site's server: nothing — no audio, no transcript."
      >
        <defs>
          <marker
            id="flow-arrow-down"
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="4"
            orient="auto"
          >
            <path d="M0,0 L8,4 L0,8 Z" className="flow-arrow-head" />
          </marker>
        </defs>
        <rect x={6} y={6} width={488} height={236} rx={12} className="flow-lane" />
        <text x={26} y={38} className="flow-lane-name">Your browser</text>
        <rect x={26} y={54} width={448} height={40} rx={8} className="flow-lane-node" />
        <text x={42} y={74} dy="0.35em" className="flow-lane-node-text">
          Your meeting audio
        </text>
        <line
          x1={250}
          y1={96}
          x2={250}
          y2={106}
          className="flow-arrow"
          markerEnd="url(#flow-arrow-down)"
        />
        <rect x={26} y={112} width={448} height={40} rx={8} className="flow-lane-node" />
        <text x={42} y={132} dy="0.35em" className="flow-lane-node-text">
          Transcription on your device
        </text>
        <line
          x1={250}
          y1={154}
          x2={250}
          y2={164}
          className="flow-arrow"
          markerEnd="url(#flow-arrow-down)"
        />
        <rect x={26} y={170} width={448} height={40} rx={8} className="flow-lane-node" />
        <text x={42} y={190} dy="0.35em" className="flow-lane-node-text">
          Transcript, summary and action items
        </text>
        <rect x={510} y={6} width={266} height={236} rx={12} className="flow-lane flow-lane-server" />
        <text x={530} y={38} className="flow-lane-name">The site&rsquo;s server</text>
        <text x={530} y={122} className="flow-lane-none">Nothing — no audio,</text>
        <text x={530} y={144} className="flow-lane-none">no transcript</text>
      </svg>
      <figcaption className="hint">
        The OpenAI credential travels from your browser straight to OpenAI; the
        site never handles it.
      </figcaption>
    </figure>
  );
}

// Sits between the FAQ's answers: where the OpenAI key lives and where the
// requests it signs go. Repeats only what the answer above it already states.
export function KeyFigure() {
  return (
    <figure className="flow-figure" data-flow="key">
      <svg
        className="flow-svg"
        viewBox="0 0 782 96"
        role="img"
        aria-label="Your browser holds your OpenAI key in local storage; requests go directly from your browser to OpenAI, and the site never sees it."
      >
        <defs>
          <marker
            id="flow-arrow-key"
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="4"
            orient="auto"
          >
            <path d="M0,0 L8,4 L0,8 Z" className="flow-arrow-head" />
          </marker>
        </defs>
        <rect x={6} y={6} width={426} height={84} rx={12} className="flow-lane" />
        <text x={26} y={38} className="flow-lane-name">Your browser</text>
        <rect x={26} y={46} width={386} height={32} rx={8} className="flow-lane-node" />
        <text x={42} y={62} dy="0.35em" className="flow-lane-node-text">
          Your OpenAI key, in local storage
        </text>
        <line
          x1={436}
          y1={62}
          x2={492}
          y2={62}
          className="flow-arrow"
          markerEnd="url(#flow-arrow-key)"
        />
        <rect x={500} y={6} width={276} height={84} rx={12} className="flow-lane" />
        <text x={520} y={38} className="flow-lane-name">OpenAI</text>
        <rect x={520} y={46} width={236} height={32} rx={8} className="flow-lane-node" />
        <text x={536} y={62} dy="0.35em" className="flow-lane-node-text">
          Summary and action items
        </text>
      </svg>
      <figcaption className="hint">
        Requests go directly from your browser to OpenAI; the site never sees
        the key.
      </figcaption>
    </figure>
  );
}
