"use client";

import { useEffect, useRef } from "react";

/**
 * Triggers an async drawer-opening handler when a non-empty URL deep-link key
 * appears, ignoring stale completions if the component unmounts or a newer
 * deep-link arrives — without cancelling when table URL-sync hooks strip
 * transient query parameters immediately after navigation.
 */
export function useNotificationDeepLink(
  deepLinkKey: string,
  onTrigger: (isCurrent: () => boolean) => void | Promise<void>
) {
  const seqRef = useRef(0);
  const unmountedRef = useRef(false);
  const onTriggerRef = useRef(onTrigger);

  useEffect(() => {
    onTriggerRef.current = onTrigger;
  }, [onTrigger]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (!deepLinkKey) return;
    const seq = ++seqRef.current;
    const isCurrent = () => !unmountedRef.current && seqRef.current === seq;
    void onTriggerRef.current(isCurrent);
  }, [deepLinkKey]);
}

