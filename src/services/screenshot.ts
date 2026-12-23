import { authHeaders } from './marketData';
import { hasScreenshotConsent } from '../engine/screenshot';

/** Matches the route's limit, so an oversized picture is not uploaded just to be refused. */
const MAX_IMAGE_CHARS = 4_000_000;
export const MAX_SIDE = 1568;

const MESSAGES: Record<string, string> = {
  'sign-in-required': 'Please sign in again to import a screenshot.',
  'members-only': 'Screenshot import is for invited members.',
  'budget-used': "This month's AI budget is used up. It's back once the owner adds credit.",
  'daily-limit': "You've reached today's limit of screenshots. Please try again tomorrow.",
  'rate-limited': 'The service is busy. Please try again in a minute.',
  unreadable: "The picture couldn't be read. Try a sharper screenshot of just the holdings table.",
  'too-large': 'That picture is too large. Crop it to the holdings table.',
  unavailable: 'Screenshot import is unavailable right now. Please try again later.',
};

export class ScreenshotError extends Error {
  /** `reason` is the server's short diagnostic code, shown so a failure can be traced. */
  constructor(code: string, reason?: string) {
    const detail = reason && /^[a-z0-9-]{1,30}$/.test(reason) ? ` (code: ${reason})` : '';
    super((MESSAGES[code] ?? MESSAGES.unavailable) + detail);
  }
}

/** The size that fits within MAX_SIDE on the long side; small pictures stay as they are. */
export function fitWithin(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Downscales the picture and re-encodes it as a base64 JPEG, which also drops its metadata. */
export async function toJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new ScreenshotError('unreadable'); });
  const canvas = document.createElement('canvas');
  Object.assign(canvas, fitWithin(bitmap.width, bitmap.height));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff'; // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
}

export async function sendScreenshot(image: string, signal?: AbortSignal) {
  if (!hasScreenshotConsent()) throw new ScreenshotError('unavailable');
  if (image.length > MAX_IMAGE_CHARS) throw new ScreenshotError('too-large');
  const res = await fetch('/api/import-screenshot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ image, mediaType: 'image/jpeg' }),
    signal,
  }).catch(() => { throw new ScreenshotError('unavailable', signal?.aborted ? undefined : 'no-connection'); });
  const body = await res.json().catch(() => ({})) as { rows?: { ticker: string; shares: number; costPerShare?: number; marketValue?: number }[]; error?: string; retryAfter?: number; reason?: string };
  if (res.ok && body.rows) return body.rows;
  if (res.status === 413) throw new ScreenshotError('too-large');
  if (!body.error) throw new ScreenshotError('unavailable', `http-${res.status}`);
  // A wait of over a minute is the daily limit; a short one is a request still in progress.
  throw new ScreenshotError(body.error === 'rate-limited' && (body.retryAfter ?? 0) > 60 ? 'daily-limit' : body.error, body.reason);
}
