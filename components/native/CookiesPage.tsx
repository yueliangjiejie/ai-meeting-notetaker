// /cookies/ — the cookies notice, exactly as frozen in content/cookies.json.
import { LegalPage } from "./LegalPage";
import type { NativeRouteProps } from "./registry";

export function CookiesPage(props: NativeRouteProps) {
  return <LegalPage {...props} />;
}
