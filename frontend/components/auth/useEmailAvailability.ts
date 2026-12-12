"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { checkEmailAvailable } from "@/lib/api/auth";
import { isValidEmail } from "@/lib/validation";

export type EmailAvailabilityStatus =
  | "idle"
  | "checking"
  | "available"
  | "taken"
  | "invalid";

const TAKEN_MESSAGE =
  "This email is already registered. Sign in or use a different email.";

/**
 * Debounced live email uniqueness check for registration forms.
 * Calls `onTaken` with an error message when the address is already registered,
 * or `undefined` when it is free / cleared.
 */
export function useEmailAvailability(
  email: string,
  onTaken: (message: string | undefined) => void,
) {
  const [status, setStatus] = useState<EmailAvailabilityStatus>("idle");
  const [hint, setHint] = useState<string | null>(null);
  const onTakenRef = useRef(onTaken);
  onTakenRef.current = onTaken;
  const requestId = useRef(0);

  const runCheck = useCallback(async (raw: string, immediate = false) => {
    const value = raw.trim();
    if (!value) {
      setStatus("idle");
      setHint(null);
      return;
    }
    if (!isValidEmail(value)) {
      setStatus("invalid");
      setHint(null);
      return;
    }

    const id = ++requestId.current;
    setStatus("checking");
    if (immediate) setHint("Checking email…");

    try {
      const res = await checkEmailAvailable(value);
      if (id !== requestId.current) return;
      if (!res.valid) {
        setStatus("invalid");
        setHint(null);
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
      setHint("Email is available.");
      onTakenRef.current(undefined);
    } catch {
      if (id !== requestId.current) return;
      setStatus("idle");
      setHint(null);
    }
  }, []);

  useEffect(() => {
    const value = email.trim();
    if (!value) {
      setStatus("idle");
      setHint(null);
      onTakenRef.current(undefined);
      return;
    }
    if (!isValidEmail(value)) {
      setStatus("invalid");
      setHint(null);
      return;
    }

    setStatus("checking");
    const handle = window.setTimeout(() => {
      void runCheck(value);
    }, 450);

    return () => window.clearTimeout(handle);
  }, [email, runCheck]);

  return {
    status,
    hint,
    checkNow: () => void runCheck(email, true),
  };
}
