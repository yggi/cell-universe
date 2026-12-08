// A phone's page for an end-to-end run: with PHONE=1 a script's page is 390 × 844 px, touch and mobile, as a phone held
// upright; without it, the script's own desktop size. SHOTS keep pictures at that size, so a small screen is looked at.
export const phone = !!process.env.PHONE;
export const pageOptions = (desktop = {}) => (phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : desktop);
