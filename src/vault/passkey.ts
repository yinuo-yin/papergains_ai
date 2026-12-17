/**
 * Browser side of passkey unlock (WebAuthn PRF extension). The PRF output is
 * a 32-byte secret that stays in memory just long enough to wrap or unwrap the
 * data key; it is never stored, logged or sent.
 */
import { fromB64Url, toB64Url, type PasskeyEntry } from '../crypto/vault';

export const PASSKEY_UNSUPPORTED = "This browser can't unlock with a passkey.";

type PrfResults = { first?: ArrayBuffer };
type PrfExtension = { enabled?: boolean; results?: PrfResults };

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export const passkeysAvailable = (): boolean =>
  typeof PublicKeyCredential !== 'undefined' && typeof navigator.credentials?.create === 'function';

function prfOf(cred: PublicKeyCredential): PrfExtension | undefined {
  return (cred.getClientExtensionResults() as { prf?: PrfExtension }).prf;
}

const prfOutput = (r: PrfResults | undefined): Uint8Array<ArrayBuffer> | null => (r?.first ? new Uint8Array(r.first) : null);

/** Turn the browser's refusals into short plain messages. */
async function ask<T>(request: () => Promise<T | null>): Promise<T> {
  try {
    const result = await request();
    if (!result) throw new Error('No passkey was returned.');
    return result;
  } catch (e) {
    if (e instanceof DOMException && e.name === 'NotAllowedError') throw new Error('The passkey prompt was cancelled or timed out.', { cause: e });
    throw e;
  }
}

/** Passkey prompt for credentials in `allowed`, asking the authenticator for each one's PRF output. */
async function getAssertion(allowed: Pick<PasskeyEntry, 'id' | 'salt'>[]): Promise<PublicKeyCredential> {
  const evalByCredential = Object.fromEntries(allowed.map(k => [k.id, { first: fromB64Url(k.salt) }]));
  return ask(() => navigator.credentials.get({
    publicKey: {
      challenge: random(32),
      rpId: location.hostname,
      userVerification: 'required',
      allowCredentials: allowed.map(k => ({ type: 'public-key', id: fromB64Url(k.id) })),
      extensions: { prf: { evalByCredential } } as AuthenticationExtensionsClientInputs,
    },
  }) as Promise<PublicKeyCredential | null>);
}

/** Make a passkey and get its PRF output. Throws PASSKEY_UNSUPPORTED if the browser or passkey has no PRF. */
export async function createPasskey(label: string, salt: string): Promise<{ id: string; prfOutput: Uint8Array<ArrayBuffer> }> {
  const cred = await ask(() => navigator.credentials.create({
    publicKey: {
      rp: { name: 'Paper Gains', id: location.hostname },
      user: { id: random(16), name: label, displayName: label },
      challenge: random(32),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      extensions: { prf: { eval: { first: fromB64Url(salt) } } } as AuthenticationExtensionsClientInputs,
    },
  }) as Promise<PublicKeyCredential | null>);
  const id = toB64Url(new Uint8Array(cred.rawId));
  const prf = prfOf(cred);
  if (!prf) throw new Error(PASSKEY_UNSUPPORTED);
  const output = prfOutput(prf.results) ?? prfOutput(prfOf(await getAssertion([{ id, salt }]))?.results);
  if (!output) throw new Error(PASSKEY_UNSUPPORTED);
  return { id, prfOutput: output };
}

/** Ask for any of the vault's passkeys and return which one answered, with its PRF output. */
export async function readPasskey(entries: PasskeyEntry[]): Promise<{ id: string; prfOutput: Uint8Array<ArrayBuffer> }> {
  const cred = await getAssertion(entries);
  const output = prfOutput(prfOf(cred)?.results);
  if (!output) throw new Error(PASSKEY_UNSUPPORTED);
  return { id: toB64Url(new Uint8Array(cred.rawId)), prfOutput: output };
}
