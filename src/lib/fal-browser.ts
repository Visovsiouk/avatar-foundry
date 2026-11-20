import { createFalClient, type FalClient } from "@fal-ai/client";

/**
 * Builds a fal client bound to one user's key.
 *
 * Always create per use — never cache this in module scope and never call
 * `fal.config()`. The SDK's exported `fal` object is a process-global
 * singleton, so configuring it would let one caller's credentials serve
 * another's request.
 *
 * `suppressLocalCredentialsWarning` is correct here: the SDK warns about
 * shipping *your* key to a browser, but under BYOK the key in the browser
 * belongs to the person using it. Verified working against fal in the
 * browser-credential spike.
 */
export function createBrowserFalClient(credentials: string): FalClient {
  return createFalClient({
    credentials,
    suppressLocalCredentialsWarning: true,
  });
}
