import { onCall } from 'firebase-functions/v2/https';
import { setGlobalOptions } from 'firebase-functions/v2';

setGlobalOptions({ maxInstances: 20 });

const rateLimit = new Map<string, number>();
export const ping = onCall((req) => {
  rateLimit.set(req.auth?.uid ?? '', Date.now());
  return { ok: true };
});
