# review/ugc-safeguards

Severity: error. Applies to any project with application source or a production bundle.

## What it catches

A feature is detected, then the project must show each required safeguard in source or i18n files.

| Feature | Detected by | Required safeguards |
| --- | --- | --- |
| UGC | Posting, commenting, chat, profile, upload and follow functions; `posts`/`comments`/`messages` collections | report, block, filter, contact, terms |
| AI-CONTENT | An AI provider SDK or endpoint (OpenAI, Anthropic, Google GenAI, Replicate, Stability, Groq and similar) | filter, report |
| DATING-ANON | Dating, matching, random or anonymous chat, nearby users | ageGate, report, block, filter, contact, terms |

One finding is reported per feature and lists the missing safeguards. Safeguard words include several languages (for example Turkish, French, German, Spanish), because they are matched against UI text.

## Why it matters

App Store 1.2 requires apps with user-generated content to filter objectionable material, let users report it and block abusers, and publish contact information. Apps that generate content with AI or match strangers are held to the same standard. Developers who do not implement safeguards, or do not fix violations after notice, can be in breach of the Developer Code of Conduct.

## Example

Bad: a `createPost()` function and nothing else.

Good: the same function plus a report action, a block action, a text filter or moderation call, a contact link and a terms screen.

## How to fix

Add the missing safeguards named in the finding. If moderation runs server-side or outside the scanned source, suppress the finding and say where it lives.

## Suppressing

In `.kontrolg.json`:

```json
{
  "suppress": [
    { "rule": "review/ugc-safeguards", "path": "src/chat/send.ts", "reason": "Messages are moderated server-side by the moderation function; report and block live in the profile screen" }
  ]
}
```

## Limits

- A safeguard counts as present when its word appears anywhere in source or i18n files, even unrelated code. It proves nothing about behaviour.
- Server-side moderation is invisible to this check.
- Feature detection is word based; unusual naming is not recognised.
