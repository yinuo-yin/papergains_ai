/** Chip colors for a signal. The text is a darker mix, so any tier color picked in settings stays readable. */
export const signalTone = (color: string) => ({
  color: `color-mix(in srgb, ${color} 60%, #14181A)`,
  background: `color-mix(in srgb, ${color} 14%, #FFFFFF)`,
});
