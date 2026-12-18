import type { Rule } from '../types.js';
import { noRemoteAssets } from './no-remote-assets.js';

/** Registry. Order is report order: highest-stakes areas first. */
export const ALL_RULES: Rule[] = [
  noRemoteAssets,
];
