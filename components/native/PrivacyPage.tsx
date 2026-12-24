// /privacy/ — the privacy policy, exactly as frozen in content/privacy.json.
import { LegalPage } from "./LegalPage";
import type { NativeRouteProps } from "./registry";

export function PrivacyPage(props: NativeRouteProps) {
  return <LegalPage {...props} />;
}
