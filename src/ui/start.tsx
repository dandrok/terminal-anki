import { render } from 'ink';
import { App } from './App.js';
import { createConfigStore } from '../storage/config-store.js';
import { resolveInterfaceMode, type InterfaceMode } from '../config/interface.js';
import type { Store } from '../state/store.js';
import type { Screen } from './screens/Screen.js';

export interface StartOptions {
  /**
   * Interface requested on the command line, if any.
   *
   * Never written anywhere: it wins over the stored preference for this run and
   * is then forgotten, which is the whole difference between `anki --cli` and
   * choosing `cli` in the settings screen.
   */
  interface?: InterfaceMode;
}

/**
 * The one place the interface choice reaches Ink.
 *
 * Exported so the mapping can be asserted directly. It is the entire
 * implementation of the feature — `cli` and `tui` are the same application, and
 * the alternate screen buffer is what "take over the terminal" actually means.
 */
export function renderOptionsFor(mode: InterfaceMode): { alternateScreen: boolean } {
  return { alternateScreen: mode === 'tui' };
}

/**
 * Run the Ink interface until the user exits.
 *
 * Every screen is Ink now, so the child-process hop that used to run the
 * @clack/prompts screens is gone — along with the constraint that made it
 * necessary, namely that Ink and that library cannot share stdin sequentially
 * within one process.
 */
export async function start(
  store: Store,
  initialScreen: Screen = 'menu',
  options: StartOptions = {}
): Promise<void> {
  // Read once, before the first frame, so the chosen theme is what paints it.
  const configStore = createConfigStore();
  const config = configStore.load();
  const mode = resolveInterfaceMode(options.interface, config);

  const instance = render(
    <App
      store={store}
      configStore={configStore}
      initialConfig={config}
      initialScreen={initialScreen}
    />,
    renderOptionsFor(mode)
  );
  await instance.waitUntilExit();

  // In fullscreen mode Ink has already restored the primary buffer on unmount.
  // Clearing afterwards would erase lines that belong to the shell — the
  // user's own history — rather than to us, so it is skipped.
  if (mode !== 'tui') {
    instance.clear();
  }
}
