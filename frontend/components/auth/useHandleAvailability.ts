"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { checkCreatorHandle } from "@/lib/api/creator";

export type HandleAvailabilityStatus =
  | "idle"
  | "checking"
  | "available"
  | "taken"
  | "invalid";

const TAKEN_MESSAGE = "This handle is already taken. Choose another.";

function normalizeHandle(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
}

function isHandleFormatValid(handle: string): boolean {
  return handle.length >= 3 && /^[a-z0-9_]+$/.test(handle);
}

/**
 * Debounced live handle uniqueness check for creator onboarding.
 * Calls `onTaken` with an error message when the handle is already used,
 * or `undefined` when it is free / cleared.
 */
export function useHandleAvailability(
  handle: string,
  onTaken: (message: string | undefined) => void,
) {
  const [status, setStatus] = useState<HandleAvailabilityStatus>("idle");
  const [hint, setHint] = useState<string | null>(null);
  const onTakenRef = useRef(onTaken);
  onTakenRef.current = onTaken;
  const requestId = useRef(0);

  const runCheck = useCallback(async (raw: string, immediate = false) => {
    const value = normalizeHandle(raw);
    if (!value) {
      setStatus("idle");
      setHint(null);
      return;
    }
    if (!isHandleFormatValid(value)) {
      setStatus("invalid");
      setHint(
        value.length < 3
          ? "Handle needs at least 3 characters (a-z, 0-9, _)."
          : "Use lowercase letters, numbers, and underscore only.",
      );
      return;
    }

    const id = ++requestId.current;
    setStatus("checking");
    if (immediate) setHint("Checking handle…");

    try {
      const res = await checkCreatorHandle(value);
      if (id !== requestId.current) return;
      if (!res.valid) {
        setStatus("invalid");
        setHint(res.message || "Enter a valid handle.");
        return;
      }
      if (!res.available) {
        const message = res.message || TAKEN_MESSAGE;
        setStatus("taken");
        setHint(message);
        onTakenRef.current(message);
        return;
      }
      setStatus("available");
      setHint("Handle is available.");
      onTakenRef.current(undefined);
    } catch {
      if (id !== requestId.current) return;
      setStatus("idle");
      setHint(null);
    }
  }, []);

  useEffect(() => {
    const value = normalizeHandle(handle);
    if (!value) {
      setStatus("idle");
      setHint(null);
      onTakenRef.current(undefined);
      return;
    }
    if (!isHandleFormatValid(value)) {
      setStatus("invalid");
      setHint(
        value.length < 3
          ? "Handle needs at least 3 characters (a-z, 0-9, _)."
          : "Use lowercase letters, numbers, and underscore only.",
      );
      return;
    }

    setStatus("checking");
    const timer = window.setTimeout(() => {
      void runCheck(value);
    }, 450);

    return () => window.clearTimeout(timer);
  }, [handle, runCheck]);

  return {
    status,
    hint,
    checkNow: () => void runCheck(handle, true),
  };
}
