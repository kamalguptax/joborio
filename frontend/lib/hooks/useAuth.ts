"use client";

import { useEffect, useState } from "react";
import { fetchMe } from "@/lib/api/auth";
import { isPublicMarketingUser } from "@/lib/auth/redirect";
import { getAuthToken } from "@/lib/auth/session";

export function useAuth() {
  const [ready, setReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [handle, setHandle] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setReady(true);
      setLoggedIn(false);
      return;
    }
    fetchMe()
      .then((u) => {
        const publicUser = isPublicMarketingUser(u);
        setLoggedIn(publicUser);
        setHandle(publicUser ? (u.creator?.handle ?? null) : null);
        setIsAdmin(u.roles?.some((r) => r.name === "admin") ?? false);
      })
      .catch(() => {
        setLoggedIn(false);
      })
      .finally(() => setReady(true));
  }, []);

  return { ready, loggedIn, handle, isAdmin };
}
