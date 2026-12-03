import * as vscode from 'vscode';
import { buildEntries, PickEntry } from './entries';
import { addRecent } from './history';
import { buildInsertion, CursorKeys, normalizeTagInput, sanitizeTagList, validateTagName } from './tags';

const RECENT_KEY = 'agentTags.recentTags';

type Item = vscode.QuickPickItem & { entry: PickEntry };

// Only one picker at a time: a repeated invocation closes the previous one.
let openPicker: vscode.QuickPick<Item> | undefined;

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('agentTags.pick', () => pickAndInsert(context)),
  );
}

export function deactivate(): void {
  openPicker?.hide();
}

async function pickAndInsert(context: vscode.ExtensionContext): Promise<void> {
  openPicker?.hide();

  // Capture the destination before any UI takes focus.
  const terminal = vscode.window.activeTerminal;
  if (!terminal) {
    void vscode.window.showWarningMessage('Agent Tags: no active terminal to insert into.');
    return;
  }

  const config = vscode.workspace.getConfiguration('agentTags');
  const presets = sanitizeTagList(config.get('presets'));
  const maxRecent = config.get<number>('maxRecentTags', 10);
  const recents = sanitizeTagList(context.globalState.get(RECENT_KEY)).slice(0, maxRecent);

  const tag = await showPicker(terminal, recents, presets);
  if (!tag) {
    return; // cancelled: terminal untouched
  }

  const dispatched = await insertPair(terminal, tag);
  // Dispatch only proves the text was sent, not that the CLI inserted it correctly.
  if (dispatched && maxRecent > 0) {
    await context.globalState.update(RECENT_KEY, addRecent(context.globalState.get(RECENT_KEY), tag, maxRecent));
  }
}

function showPicker(
  terminal: vscode.Terminal,
  recents: readonly string[],
  presets: readonly string[],
): Promise<string | undefined> {
  return new Promise((resolve) => {
    const picker = vscode.window.createQuickPick<Item>();
    openPicker = picker;
    let settled = false;
    const finish = (tag: string | undefined) => {
      if (!settled) {
        settled = true;
        resolve(tag);
      }
    };

    picker.title = `Agent Tags → ${terminal.name}`;
    picker.placeholder = 'Pick a tag or type a new name, then Enter (Esc cancels)';
    picker.matchOnDescription = false;
    picker.matchOnDetail = false;

    const refresh = () => {
      const items = buildEntries(picker.value, recents, presets).map(toItem);
      picker.items = items;
      // Make Enter on a new name choose "create", never a fuzzy match.
      const first = items.find((i) => i.entry.kind === 'create' || i.entry.kind === 'invalid');
      if (first) {
        picker.activeItems = [first];
      }
    };

    const disposables: vscode.Disposable[] = [
      picker.onDidChangeValue(refresh),
      picker.onDidAccept(() => {
        const item = picker.activeItems[0] ?? picker.selectedItems[0];
        const tag = resolveAccepted(item?.entry, picker.value);
        if (!tag) {
          return; // invalid or nothing selected: keep the picker open
        }
        finish(tag);
        picker.hide();
      }),
      vscode.window.onDidCloseTerminal((closed) => {
        if (closed === terminal) {
          void vscode.window.showWarningMessage('Agent Tags: the target terminal was closed; nothing inserted.');
          picker.hide();
        }
      }),
      picker.onDidHide(() => {
        finish(undefined);
        for (const d of disposables) {
          d.dispose();
        }
        picker.dispose();
        if (openPicker === picker) {
          openPicker = undefined;
        }
      }),
    ];

    refresh();
    picker.show();
  });
}

function resolveAccepted(entry: PickEntry | undefined, value: string): string | undefined {
  if (!entry) {
    const tag = normalizeTagInput(value);
    return validateTagName(tag).ok ? tag : undefined;
  }
  switch (entry.kind) {
    case 'tag':
    case 'create':
      return entry.tag;
    default:
      return undefined;
  }
}

function toItem(entry: PickEntry): Item {
  switch (entry.kind) {
    case 'separator':
      return { entry, label: entry.label, kind: vscode.QuickPickItemKind.Separator };
    case 'tag':
      return { entry, label: entry.tag };
    case 'create':
      // Label equals the typed text so it ranks as an exact match in VS Code's filtering;
      // the description shows the formatted tag that will be inserted.
      return {
        entry,
        label: entry.input,
        description: `${entry.existing ? 'Use' : 'Create'} <${entry.tag}>`,
        alwaysShow: true,
      };
    case 'invalid':
      return { entry, label: 'Invalid tag name', description: entry.reason, alwaysShow: true };
  }
}

async function insertPair(terminal: vscode.Terminal, tag: string): Promise<boolean> {
  if (!vscode.window.terminals.includes(terminal)) {
    void vscode.window.showWarningMessage('Agent Tags: the target terminal no longer exists; nothing inserted.');
    return false;
  }

  const config = vscode.workspace.getConfiguration('agentTags');
  const method = config.get<string>('insertionMethod', 'sendText');
  const cursorKeys = config.get<CursorKeys>('cursorKeys', 'csi') === 'ss3' ? 'ss3' : 'csi';
  const text = buildInsertion(tag, cursorKeys); // contains no CR/LF

  terminal.show(false);

  if (method === 'sendSequence') {
    // sendSequence always targets the active terminal: abort if it is not ours.
    if (vscode.window.activeTerminal !== terminal) {
      void vscode.window.showWarningMessage('Agent Tags: could not confirm the target terminal is active; nothing inserted.');
      return false;
    }
    await vscode.commands.executeCommand('workbench.action.terminal.sendSequence', { text });
    return true;
  }

  // false = do not append a newline; the prompt is never submitted.
  terminal.sendText(text, false);
  return true;
}
