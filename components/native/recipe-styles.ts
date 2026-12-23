// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>.
// The page's geometry is the platform's layout kit (app/frame.css); the site's
// look is this recipe and the styles its engineer writes. Rules that fetch,
// execute or cover the page are not allowed in it.
export const recipeStyles: string = ":root{--background:#141B18;--surface:#202B26;--surface-alt:#F4F1E8;--text:#EDE9DE;--text-muted:#B9C2B8;--accent:#F2C230;--on-accent:#2A2410;--secondary:#7FD1B9;--line:#3A4740;--radius:14px;--radius-control:8px;--on-paper:#1C241F;--on-paper-muted:#5A6459;}::selection{background:var(--accent);color:var(--on-accent);}:focus-visible{outline:2px solid var(--accent);outline-offset:2px;}a:focus-visible{outline-offset:3px;}";
