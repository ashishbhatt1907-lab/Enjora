import { LandingPageFrame, type LandingPageProps } from "./LandingPageFrame";
export { LandingPageFrame, applyBackgroundPresentation } from "./LandingPageFrame";
export type { LandingPageFrameProps, LandingPageProps } from "./LandingPageFrame";

export function SublevelStudioLandingPage(props: LandingPageProps) {
  return (
    <LandingPageFrame
      {...props}
      title="Enjora — Find Your People. Live Your Interests."
      sourceUrl="/landing-pages/sublevel-studio.html"
    />
  );
}
