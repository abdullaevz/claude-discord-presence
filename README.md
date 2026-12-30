<div align="center">

<img src="assets/preview.svg" alt="Example Discord activity card showing Claude Code" width="100%">

<br><br>

[![License: MIT](https://img.shields.io/badge/license-MIT-5865F2?style=flat-square)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude_Code-plugin-D97757?style=flat-square)](#install)
[![Dependencies: none](https://img.shields.io/badge/dependencies-none-43B581?style=flat-square)](plugins/discord-presence/scripts/presence.js)

**Show on your Discord profile that you are working in Claude Code.**<br>
No setup, no tokens, no npm packages.

[Install](#install) · [Customize](#customize) · [How it works](#how-it-works) · [Privacy](#privacy) · [Troubleshooting](#troubleshooting)

</div>

---

## Features

- **Automatic**: appears when a session starts, disappears when it ends
- **Live status**: Thinking, Editing code, Running commands, Waiting for input
- **Your style**: pick the activity type and write your own text
- **Several sessions**: shows one activity with a session count
- **Private by default**: the project name stays hidden until you turn it on

## Install

You need [Node.js](https://nodejs.org) and the **Discord desktop app**. Run these in Claude Code, one at a time:

```text
/plugin marketplace add abdullaevz/claude-discord-presence
```

```text
/plugin install discord-presence@claude-discord-presence
```

Start a new session and check your Discord profile. That's it.

## Customize

Run the command below to choose from a menu:

```text
/discord-presence:discord-presence
```

Or say what you want after it, for example `watching, details "Exploring the forest"`.

| Setting | Default | What it does |
|:--|:--|:--|
| `enabled` | `true` | Turns the activity on or off |
| `type` | `playing` | `playing`, `listening`, `watching` or `competing` |
| `details` | `Coding with Claude` | First line of text |
| `state` | `auto` | Second line: `auto` for live status, or your own text |
| `showState` | `true` | Shows or hides the second line |
| `showProject` | `false` | Shows the project folder name instead of `details` |
| `extraHours` | `0` | Hours added to the elapsed time, `0` shows the real time |
| `clientId` | built in | Your own Discord application, for a different name and icon |

Settings are stored in `~/.claude/discord-presence/config.json` and survive plugin updates.

<details>
<summary><b>Use your own name and icon</b></summary>

<br>

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications). Its name is what people see on your profile.
2. Upload an **App Icon** if you want one.
3. Copy the **Application ID** and run `/discord-presence:discord-presence set clientId <ID>`.

The Application ID is public. Never share a bot token or client secret, this plugin does not need them.

</details>

## How it works

<div align="center">

**Claude Code hooks** &nbsp;→&nbsp; **Background process** &nbsp;→&nbsp; **Discord desktop app** &nbsp;→&nbsp; **Your profile**

</div>

Claude Code hooks report what the session is doing. A small background process passes it to the Discord app on your computer, and exits when no active session is left. The activity also hides after 15 minutes of waiting for you.

## Privacy

| Sent to Discord | Never sent |
|:--|:--|
| Activity type and your two text lines | Prompts and replies |
| Elapsed time and session count | Code and file names |
| Project folder name, only if you turn it on | Commands and their output |

The plugin itself makes no internet requests. It only talks to the Discord app on your computer.

## Troubleshooting

| Problem | Try this |
|:--|:--|
| Nothing on your profile | Turn on activity sharing in Discord: **Settings > Activity Privacy** |
| Still nothing | Use the desktop app, the browser version is not supported |
| `Invalid Client ID` | Check the Application ID you set |
| Something else | Run `/discord-presence:discord-presence status` and read the log |

> [!NOTE]
> Tested on Windows. macOS and Linux are supported in the code but not tested yet. Reports are welcome.

## License

[MIT](LICENSE)

<div align="center">
<sub>Unofficial project, not affiliated with Anthropic or Discord.</sub>
</div>
