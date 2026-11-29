"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase-browser";

// undefined while restoring browser storage, null after confirming the user is signed out.
const FreelancerSession = createContext<Session | null | undefined>(undefined);

export function FreelancerSessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>();
  useEffect(() => {
    const { data } = supabaseBrowser.auth.onAuthStateChange((_event, current) => {
      setSession(current);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return <FreelancerSession.Provider value={session}>{children}</FreelancerSession.Provider>;
}

export function useFreelancerSession() {
  return useContext(FreelancerSession);
}
