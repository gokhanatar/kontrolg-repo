import { initializeAppCheck } from 'firebase/app-check';
export const start = (app: unknown) => initializeAppCheck(app as never, { provider: {} as never });
