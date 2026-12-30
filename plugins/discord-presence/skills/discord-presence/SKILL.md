---
name: discord-presence
description: Control the Claude Code activity on the user's Discord profile (Rich Presence) - turn it on or off, check status, choose the activity type (Playing, Listening, Watching, Competing), and set the details and state text. Use for "discord presence", "discord status", "discord etkinlik", "etkinlik türü", "discordda görünsün/görünməsin".
---

Hooks update Discord automatically. This skill only changes the settings, stored in `~/.claude/discord-presence/config.json`.

Script: `node "${CLAUDE_PLUGIN_ROOT}/scripts/presence.js"`, called `presence` below.

## No arguments, or the user wants to choose

1. Run `presence status` to see the current settings.
2. Ask with one AskUserQuestion call, in the user's language, marking the current values:
   - **Activity type**: Playing / Listening / Watching / Competing
   - **Details** (first line): keep the current text / `Coding with Claude` / project folder name (visible to others). Custom text goes in "Other".
   - **State** (second line): live status (Thinking, Editing code...) / hidden. Custom text goes in "Other".
3. Apply all answers in one `presence set` command, then confirm what will be shown.

## Direct requests

If the arguments already say what to change, run the command without asking.

| Request | Command |
|---|---|
| Turn on / off | `presence on` / `presence off` |
| Status, troubleshooting | `presence status` |
| Activity type | `presence set type playing` (or `listening`, `watching`, `competing`) |
| Details text | `presence set showProject false details "<text>"` |
| Project folder name as details | `presence set showProject true` |
| Fixed state text | `presence set showState true state "<text>"` |
| Live state | `presence set showState true state auto` |
| Add hours to the elapsed time (0 = real time) | `presence set extraHours 600` |
| Hide the state line | `presence set showState false` |
| Another Application ID (optional, one is built in) | `presence set clientId <ID>` |

`set` takes several `key value` pairs at once. Texts are 2-128 characters. The app name itself comes from the Discord application and cannot be set here.

Changes apply within about 4 seconds, or on the next prompt if the background process was not running.

Troubleshooting: `shown:` in the status log means Discord accepted the activity. If it is still not visible, the user should check Discord Settings > Activity Privacy. `Invalid Client ID` means the Application ID is wrong. No log at all means Node.js is missing or the desktop Discord app is not running (the browser version does not work).
