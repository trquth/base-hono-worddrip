# Proposal

## Why

A word card showed two examples at once: the dictionary sentence and the AI sentence. The AI sentence is the better one, so the card should show only that, and fall back to the dictionary sentence when the AI cannot produce one.

## What Changes

- With an AI example the card shows `✨ AI Ex.` and its `🇻🇳` translation and no `📝 Ex.` line; without one (Gemini off or failing) it shows the dictionary `📝 Ex.` line, as before.
- The card icons and labels are refreshed (`🔎` for the meaning, `📝 Ex.`, `✨ AI Ex.`); `wordMeaningText` (`src/services/telegram-template.service.ts`) builds the card.
- Depends on `feat-word-examples-12-26`: archive that change first, because both modify the same requirement and this one restates it with that change's prompt wording.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `word-examples`: the AI example replaces the dictionary example on the card instead of being added under it.

## Impact

`src/services/telegram-template.service.ts`, `test/services/template.spec.ts`, `test/services/bot.spec.ts`, `docs/architecture.md`.
