// /refund/ — the refund policy, exactly as frozen in content/refund.json.
// No billing exists today (publicSalesAllowed is false), so the page says the
// no-payments fact plainly and keeps the same legal-page shape as the other
// trust pages.

import { LegalPage } from "./LegalPage";
import type { NativeRouteProps } from "./registry";

export function RefundPage(props: NativeRouteProps) {
  return <LegalPage {...props} />;
}
