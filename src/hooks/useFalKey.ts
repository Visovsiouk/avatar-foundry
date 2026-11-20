"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createBrowserFalClient } from "@/lib/fal-browser";
import {
  loadApiKey,
  saveApiKey,
  clearApiKey,
  apiKeyStorage,
  type KeyStorage,
} from "@/lib/api-key";

/**
 * The user's fal key and the client built from it.
 *
 * Grouped into a hook because these five pieces of state only ever change
 * together, and because the client's construction carries a rule worth keeping
 * in one place: one client per key, never module-scoped, never via
 * `fal.config()` — that singleton is process-global and would leak credentials
 * between callers.
 */
export function useFalKey() {
  const [apiKey, setApiKey] = useState("");
  const [storage, setStorage] = useState<KeyStorage | null>(null);

  // Browser storage isn't available during the server render, so the key is
  // read after mount rather than during it.
  useEffect(() => {
    setApiKey(loadApiKey());
    setStorage(apiKeyStorage());
  }, []);

  const client = useMemo(
    () => (apiKey ? createBrowserFalClient(apiKey) : null),
    [apiKey]
  );

  const save = useCallback((key: string, where: KeyStorage) => {
    saveApiKey(key, where);
    setApiKey(key);
    setStorage(where);
  }, []);

  const clear = useCallback(() => {
    clearApiKey();
    setApiKey("");
    setStorage(null);
  }, []);

  /** Uploads straight to fal on the user's key — nothing transits our server. */
  const upload = useCallback(
    async (file: File) => {
      if (!client) throw new Error("Add your fal key before uploading.");
      return client.storage.upload(file);
    },
    [client]
  );

  return { apiKey, storage, client, save, clear, upload };
}
