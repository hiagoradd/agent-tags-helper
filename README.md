# Agent Tags (prototype: Smart Quick Pick)

Inserts `<tag></tag>` into a CLI prompt running in the VS Code integrated terminal
(for example Claude Code) and moves the cursor between the tags. The prompt is never
submitted. Nothing is read from the terminal, and the extension makes no network
calls and collects no telemetry. Only tag names are stored, never prompt contents.

## Run it

```sh
npm install
npm test          # unit tests: validation, pair generation, history, picker entries
```

### Install into VS Code

```sh
npm run install-ext   # compile, package agent-tags.vsix, install (replaces the old copy)
```

Then run **Developer: Reload Window**. The script uses VS Code's CLI inside
`/Applications/Visual Studio Code.app`; set `VSCODE_CLI` to point elsewhere (for example
`VSCODE_CLI=code` or the Insiders app).

### Try without installing

Open this folder in VS Code, press **F5** to start an Extension Development Host, open
a terminal there and start a **disposable** `claude` session.

- Command: **Agent Tags: Insert Tag…** (`agentTags.pick`)
- Default key: **Cmd+Option+,** (⌘⌥,; VS Code writes Option as `alt` in keybinding files) (only when the terminal has focus). Cmd+Shift+X was not
  used because it opens the Extensions view. Run "Record Keys" in Keyboard Shortcuts to check for conflicts on your setup.

In the picker, choose a recent tag or a preset, or type a name and press Enter. You can
type with spaces: `user information` becomes `<user_information>` (ends trimmed, each run of
spaces turned into `_`). The top entry shows what will be inserted, such as **Create
`<slack_thread>`**, or **Use `<user_information>`** when the formatted name is already a known
tag. Enter picks it. Esc cancels without touching the terminal.

### Custom keybinding

```json
{ "key": "cmd+alt+,", "command": "agentTags.pick", "when": "terminalFocus" }
```

`terminalFocus` doesn't tell a Claude Code prompt apart from a shell. If you invoke the
picker at a plain shell prompt, it inserts the tags there too. If a non-Cmd binding gets sent
to the shell instead of reaching VS Code, add `agentTags.pick` to
`terminal.integrated.commandsToSkipShell`.

## Settings

| Setting | Default | Purpose |
|---|---|---|
| `agentTags.presets` | 9 tags from the brief | Tags always offered in the picker |
| `agentTags.maxRecentTags` | 10 | Size of the recent-tags list (0 turns it off) |
| `agentTags.insertionMethod` | `sendText` | `sendText` writes to the terminal captured before the picker opened. `sendSequence` writes to the active terminal and aborts if that isn't the captured one |
| `agentTags.cursorKeys` | `csi` | Left-arrow sequence: `csi` = `ESC [ D`, `ss3` = `ESC O D` |

The last two settings exist only to compare behavior. Keep whichever works.

## Manual test checklist

Type a marker such as `XYZ` right after each insertion to confirm the cursor is inside the pair.

1. Empty prompt → `<context>XYZ</context>`
2. End of prompt: `fix the bug |` → `fix the bug <context>XYZ</context>`
3. Middle of a prompt with text after the cursor: the text after the cursor is kept exactly
4. Multiline prompt (Shift+Enter or `\` newline) and long wrapped lines
5. Nested tag: invoke again while inside a pair
6. Unicode around the tags: `café 日本 |🙂` is kept
7. Typing `cont` then Enter creates `cont` (not `context`). Typing `context` then Enter picks the preset. Typing `user information` inserts `<user_information>`; `slack thread` inserts `<slack_thread>`
8. Invalid names (`1x`, `<x>`, `a/b`): Enter does nothing and the picker stays open
9. Esc → terminal unchanged
10. Enter in the picker **never** submits the Claude Code prompt
11. No literal `^[[D`, no `[Pasted text]` placeholder, no extra newline
12. No terminal open → warning message. Closing the terminal while the picker is open → picker closes and nothing is inserted
13. Two terminals: focus terminal A, open the picker, then switch to B. With `sendText` the tags still go to A. With `sendSequence` the extension aborts
14. Invoking the command again quickly closes the previous picker
15. Recent tags: newest first, no duplicates, limited to the configured size, and still there after a restart
16. Try `insertionMethod` × `cursorKeys` combinations if the default misbehaves

## Results matrix (fill in)

Environment: VS Code `____`, Claude Code `____`, macOS `____`, shell `____`

| Case | sendText + csi | sendText + ss3 | sendSequence + csi | sendSequence + ss3 |
|---|---|---|---|---|
| Empty prompt | | | | |
| End of prompt | | | | |
| Middle, text after cursor kept | | | | |
| Multiline / wrapped | | | | |
| Nested | | | | |
| Unicode kept | | | | |
| No escape/paste artifacts | | | | |
| Enter never submits | | | | |
| Correct terminal targeted | | | | |

## Layout

- `src/tags.ts`: validation (`/^[A-Za-z_][A-Za-z0-9_.-]*$/`, max 64 characters) and pair generation
- `src/history.ts`: bounded, deduplicated recent list
- `src/entries.ts`: picker contents (create, invalid, recent, presets)
- `src/extension.ts`: Quick Pick UI and terminal insertion
- `src/test/`: unit tests (`node:test`; they don't import the VS Code API)
