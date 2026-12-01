export type LandingPageCustomization = Record<string, string | number | undefined>;

export function applyPageCustomization(
  _frame: HTMLIFrameElement | null,
  _customization?: LandingPageCustomization,
) {
  // No-op when no typography overrides are passed.
}

export function postPageCustomization(
  _frame: HTMLIFrameElement | null,
  _customization?: LandingPageCustomization,
) {
  // No-op when no typography overrides are passed.
}
