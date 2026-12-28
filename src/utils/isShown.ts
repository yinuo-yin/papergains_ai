/** Whether an element is rendered. Safari before 17.4 has no checkVisibility. */
export const isShown = (el: Element): boolean => el.checkVisibility?.() ?? el.getClientRects().length > 0;
