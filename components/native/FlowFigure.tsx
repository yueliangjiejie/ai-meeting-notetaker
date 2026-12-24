// Code-drawn diagrams for two long home-page sections. "How it works" previews
// its own four steps as a numbered pipeline; "Your audio never leaves your
// browser" shows where the data goes — the browser lane against the site's
// server. Drawn in markup and the site's own tokens, no images: the figures
// repeat only what the copy around them already states.

type Step = { title: string };

export function PipelineFigure({ steps }: { steps: Step[] }) {
  return (
    <figure className="flow-figure" data-flow="pipeline">
      <ol className="flow-row">
        {steps.map((step, index) => (
          <li key={step.title} className="flow-node">
            <span className="flow-index" aria-hidden="true">{index + 1}</span>
            <span className="flow-label">{step.title}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

export function PrivacyFlowFigure() {
  return (
    <figure className="flow-figure" data-flow="privacy">
      <div className="privacy-lanes">
        <div className="flow-lane">
          <p className="flow-lane-name">Your browser</p>
          <ol className="flow-lane-steps">
            <li>Your meeting audio</li>
            <li>Transcription on your device</li>
            <li>Transcript, summary and action items</li>
          </ol>
        </div>
        <div className="flow-lane flow-lane-server">
          <p className="flow-lane-name">The site&rsquo;s server</p>
          <p className="flow-lane-none">Nothing — no audio, no transcript</p>
        </div>
      </div>
      <figcaption className="hint">
        The OpenAI credential travels from your browser straight to OpenAI; the
        site never handles it.
      </figcaption>
    </figure>
  );
}
