# Community Support Bot

An unofficial demo Discord bot for the community of a bandwidth-sharing network (modelled on Grass). It is not affiliated with Grass or Wynd Labs. It was built to show how I'd approach the Community Support Specialist role: keep the server safe, answer the repeat questions, make bug reports that engineering can act on, and turn chatter into a weekly signal for the product team.

**Live work sample:** https://whizztimmy.github.io/community-support-bot/ (community report, support playbook, and this bot's output). The page source is in `docs/`.

## What it does

| Job | How |
|---|---|
| **Scam filter** | Scores every message on weighted signals: seed phrase requests, "DM me" support offers, lookalike or homograph domains, link shorteners, outside invites, urgency bait, new accounts. 8 or more: delete, 30 min timeout, log. 4 to 7: flag for a moderator with one-click actions. Warnings like "never share your seed phrase" are recognised and left alone. |
| **Impersonation watch** | On join and name change, compares display names to staff names (with leetspeak and Cyrillic folded) and role words like "Support" or "Official". Only flags; renaming is the moderator's call. |
| **Sourced FAQ answers** | Answers ten common questions (0% Network Quality, stuck on Connecting, points not increasing, wallet, claims, devices, safety) in support channels. Every answer links the official page it came from. Cooldowns stop it repeating itself. |
| **Bug report gate** | `/report-bug` opens a form. Reports missing an OS, version, two reproducible steps or expected vs actual are bounced back with exactly what to add, and an "Edit my report" button that keeps what they typed. Good reports go to the escalation channel with severity and a thread. |
| **Weekly digest** | Tags support and feedback messages by theme, then posts this week vs last week to the product channel every Monday 09:00 UTC: top themes, what's new, what's fading, two redacted example quotes each. No usernames are stored. |

Mod commands: `/digest`, `/scan <text>` (shows exactly how the filter scores something). Everyone: `/faq`, `/report-bug`.

## Try it without Discord

```
npm install
npm run simulate
npm test
```

`simulate` runs 28 sample messages, 7 member names and 2 bug reports through the same pipeline the bot uses and prints every decision with its reasons, followed by the digest it would post.

## Run it in a test server

1. Create an application at discord.com/developers, add a bot, and enable the **Message Content** and **Server Members** intents.
2. Invite it with these permissions: Manage Messages, Moderate Members, Manage Nicknames, Create Public Threads, Send Messages, Embed Links.
3. `cp .env.example .env` and fill in the IDs.
4. `npm run register`, then `npm start`.

## Design choices

- **Every decision carries its reasons.** A moderator sees `+6 lookalike-domain: grass-airdrop.sbs`, not just "removed". Each false positive becomes a test case.
- **Remove only when it's clear, review when it isn't.** A lone "DM me" from a helpful member goes to review. A lookalike domain plus "claim now" is removed.
- **The bot never touches account specifics.** Account problems are pointed to the dashboard chat. Every answer ends with a reminder that staff never DM first.
- **Matching uses stems.** An earlier version of my triage tool matched "blocked" but not "blocking", so the most urgent ticket sorted to the bottom. The stemmer and its tests exist because of that.
- **Logic is separated from Discord.** `src/lib` has no Discord dependency. That is why the simulator and tests can run offline.

## Layout

```
src/lib/normalize.js     folding, tokenising, stemming
src/lib/scam.js          message scoring
src/lib/impersonation.js display name checks
src/lib/faq.js           sourced answers and matching
src/lib/themes.js        themes, severity, request detection
src/lib/escalation.js    bug report validation
src/lib/digest.js        weekly comparison and formatting
src/lib/pipeline.js      one decision per message (shared by bot and simulator)
src/bot.js               Discord wiring
```

FAQ facts were checked against grass.io and the Grass docs on 2026-11-27. Products change, so recheck the `source` links before relying on them.
