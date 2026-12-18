import type { ProjectContext, SourceFile } from '../../types.js';

export const IS_TEST = /\.(test|spec)\.[cm]?[jt]sx?$/;
const JS = /\.[cm]?[jt]sx?$/;
const JS_SKIP = ['android', 'ios', 'dist'];
const TEST_DIRS = ['tests', 'test', '__tests__'];

/**
 * JavaScript/TypeScript sources of the web layer, split into app code and tests.
 * Tests may live outside src/ (tests/, test/, __tests__/), so those are read too.
 */
export function jsSources(ctx: ProjectContext): { code: SourceFile[]; tests: SourceFile[] } {
  const inSrc = ctx.files(['src'], JS, { skip: JS_SKIP });
  const outside = ctx.files(TEST_DIRS.filter((d) => ctx.exists(d)), JS, { skip: JS_SKIP });
  return {
    code: inSrc.filter((f) => !IS_TEST.test(f.path)),
    tests: [...inSrc, ...outside].filter((f) => IS_TEST.test(f.path)),
  };
}
