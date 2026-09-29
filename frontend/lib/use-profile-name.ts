"use client";

import { useEffect, useState } from "react";
import { getDisplayName } from "./profile";

export function useProfileName(userId: string | undefined) {
  const [displayName, setDisplayName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setDisplayName(null);
    if (!userId) return () => { active = false; };
    getDisplayName(userId)
      .then((name) => { if (active) setDisplayName(name); })
      .catch(() => { if (active) setDisplayName(null); });
    return () => { active = false; };
  }, [userId]);

  return displayName;
}
