import { useEffect, useMemo, useState } from 'react';
import { createUpdateCache } from '../../storage/update-cache.js';
import {
  checkForUpdate,
  knownUpdate,
  shouldCheckForUpdates,
  type UpdateInfo
} from '../../update/check.js';
import { APP_VERSION } from '../../version.js';

/**
 * The newer version, if one is known or turns up.
 *
 * Two phases, in this order on purpose:
 *
 * 1. Whatever the cache already says is available *synchronously*, so a user
 *    who was told yesterday is told immediately rather than after a round trip.
 * 2. Then, only if that memory is a day old, a background refresh. Nothing
 *    waits on it and nothing fails if it does — the frame is already on screen.
 *
 * Returns null when there is nothing to say, which is the overwhelmingly common
 * case and must cost nothing visible.
 */
export function useUpdateCheck(): UpdateInfo | null {
  const cache = useMemo(() => createUpdateCache(), []);
  const enabled = useMemo(() => shouldCheckForUpdates(), []);

  const [update, setUpdate] = useState<UpdateInfo | null>(() =>
    enabled ? knownUpdate(cache.read(), APP_VERSION) : null
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;

    void checkForUpdate({
      currentVersion: APP_VERSION,
      cache: cache.read(),
      save: cache.write
    })
      .then(next => {
        // Unmounting into a setState is harmless in React, but the check runs
        // for up to two seconds and a stale write would be a surprise.
        if (!cancelled) {
          setUpdate(next);
        }
      })
      .catch(() => {
        // checkForUpdate already turns every failure into "no news".
      });

    return () => {
      cancelled = true;
    };
  }, [cache, enabled]);

  return update;
}
