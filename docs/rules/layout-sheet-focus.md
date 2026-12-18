# layout/sheet-focus

Severity: error. Applies to projects with web sources (`.tsx`, `.jsx`, `.ts`, `.js`, `.vue`, `.svelte`). Sources are read from `src/` when it exists, otherwise from the project root. Test files and the folders `dist`, `www`, `ios`, `android` and `qa` are skipped.

## What it catches

| Code | Check |
| --- | --- |
| DIALOG-NO-PORTAL | A file renders `role="dialog"` or `role="alertdialog"` but uses no portal (`createPortal`, `<Portal`, `Teleport`) and no native `<dialog>` with `showModal()`. |
| DIALOG-NO-CLOSE | A dialog file has no close path: no `onClick={onClose}` (or `onDismiss`, `onCancel`), no `Escape` handling, no `onCancel`, and no `aria-label` with "close". |
| FOCUS-EFFECT-NO-DEPS | A `useEffect` or `useLayoutEffect` that calls `.focus()` has no dependency array. |
| FOCUS-EFFECT-CALLBACK-DEP | The same kind of effect lists a callback in its dependencies (`onX`, `close`, `onClose`, `handler`, `callback`). |

The focus checks run on every file, not only on dialog files.

## Why it matters

A dialog that sits inside a scrolling screen makes iOS scroll the screen instead of the dialog, so a bottom "OK" button can end up off screen. A focus effect that runs on every render moves focus back to its field while the user types in another one. A dialog with no close path traps the user (App Store 2.1). These bugs do not show up in a desktop browser.

## Example

Bad:

```tsx
useEffect(() => { box.current?.focus(); }, [onClose]);
```

Good:

```tsx
useEffect(() => { box.current?.focus(); }, []);
return createPortal(<div role="dialog">...</div>, document.body);
```

## How to fix

Render dialogs with `createPortal(..., document.body)` or a native `<dialog>`. Run the focus effect once with an empty dependency array, and keep callbacks in a ref. Give every dialog a labelled close button, close on Escape and close on a backdrop tap.

## Suppressing

In `.kontrolg.json`:

```json
{
  "suppress": [
    { "rule": "layout/sheet-focus", "path": "src/components/Tour.tsx", "reason": "Rendered by a library that already mounts it at the document body" }
  ]
}
```

## Limits

- The rule reads source text. It does not open the app, so it cannot see a dialog that is too tall for the screen, a button hidden behind another element, or a dialog that does not close when tapped.
- The portal check is per file. A dialog component that gets its portal from a wrapper in another file is reported; suppress it with a reason.
- A close path is detected by common names. A dialog that closes through a differently named prop is reported.
