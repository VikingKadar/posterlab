"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { clearOldTracking, hasGpc, privacyHeaders, recordPublicVisit } from "@/lib/tracking-client";

type Options = { analytics: boolean; ads: boolean };
const initial = { ready: false, enabled: false, decided: false, gpc: false, analytics: false, ads: false, error: "" };

export function usePrivacyChoices() {
  const [view, setView] = useState(initial);
  const [saving, setSaving] = useState(false);
  const path = usePathname();
  const generation = useRef(0);
  const pending = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const visited = useRef(false);

  const update = useCallback(async (choices?: Options) => {
    if (pending.current) return false;
    const run = ++generation.current;
    if (choices) {
      pending.current = true;
      setSaving(true);
    }
    try {
      const response = await fetch("/api/privacy", {
        method: choices ? "POST" : "GET",
        cache: "no-store", headers: privacyHeaders(), referrerPolicy: "no-referrer",
        body: choices ? JSON.stringify(choices) : undefined, signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) throw new Error();
      const saved = await response.json();
      if (run !== generation.current) return false;
      const gpc = hasGpc() || saved.gpc === true;
      const next = { ready: true, enabled: saved.enabled === true, decided: saved.decided === true, gpc, error: "",
        analytics: saved.analytics === true, ads: !gpc && saved.ads === true };
      setView(next);
      if (choices) channel.current?.postMessage("refresh");
      if (saved.enabled === true && !visited.current && (next.analytics || next.ads)) {
        visited.current = true;
        recordPublicVisit(next);
      }
      return true;
    } catch {
      if (generation.current === run) setView({ ...initial, ready: true, gpc: hasGpc(),
        error: "We couldn’t confirm your choices. Please try again." });
      return false;
    } finally {
      if (choices) {
        pending.current = false;
        setSaving(false);
      }
    }
  }, []);

  useEffect(() => {
    clearOldTracking();
    const sequence = generation;
    const refresh = () => { void update(); };
    const changes = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("pl-privacy") : null;
    if (changes) changes.onmessage = refresh;
    channel.current = changes;
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      ++sequence.current;
      changes?.close();
      channel.current = null;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [update]);

  useEffect(() => {
    visited.current = false;
    void update();
  }, [path, update]);

  return { ...view, saving, save: update };
}
