import { useState, useEffect, useCallback } from "react";

interface AuthState {
  isAuthenticated: boolean;
  isLoading: boolean;
  householdName: string | null;
  profileComplete: boolean;
  sendOtp: (email: string) => Promise<boolean>;
  verifyOtp: (email: string, code: string) => Promise<{ ok: boolean; profileComplete: boolean }>;
  sendOtpPhone: (phone: string) => Promise<{ ok: boolean; error?: string }>;
  verifyOtpPhone: (phone: string, code: string) => Promise<{ ok: boolean; profileComplete: boolean }>;
  verifyRomyCode: (code: string) => Promise<{ ok: boolean; profileComplete: boolean }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export function useAuth(): AuthState {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [householdName, setHouseholdName] = useState<string | null>(null);
  const [profileComplete, setProfileComplete] = useState(false);

  const fetchUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/user", { credentials: "include" });
      const data = await res.json();
      setIsAuthenticated(data.authenticated === true);
      setHouseholdName(data.householdName ?? null);
      setProfileComplete(data.profileComplete === true);
    } catch {
      setIsAuthenticated(false);
    }
  }, []);

  useEffect(() => {
    fetchUser().finally(() => setIsLoading(false));
  }, [fetchUser]);

  const refreshProfile = useCallback(async () => {
    await fetchUser();
  }, [fetchUser]);

  const sendOtpPhone = useCallback(async (phone: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch("/api/auth/send-otp-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error ?? "Failed to send code" };
      return { ok: true };
    } catch {
      return { ok: false, error: "Failed to send code" };
    }
  }, []);

  const verifyOtpPhone = useCallback(async (phone: string, code: string): Promise<{ ok: boolean; profileComplete: boolean }> => {
    const res = await fetch("/api/auth/verify-otp-phone", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ phone, code }),
    });
    if (res.ok) {
      const data = await res.json();
      setIsAuthenticated(true);
      setHouseholdName(data.householdName ?? null);
      setProfileComplete(data.profileComplete === true);
      return { ok: true, profileComplete: data.profileComplete === true };
    }
    return { ok: false, profileComplete: false };
  }, []);

  const sendOtp = useCallback(async (email: string): Promise<boolean> => {
    const res = await fetch("/api/auth/send-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email }),
    });
    return res.ok;
  }, []);

  const verifyOtp = useCallback(async (email: string, code: string): Promise<{ ok: boolean; profileComplete: boolean }> => {
    const res = await fetch("/api/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, code }),
    });
    if (res.ok) {
      const data = await res.json();
      setIsAuthenticated(true);
      setHouseholdName(data.householdName ?? null);
      setProfileComplete(data.profileComplete === true);
      return { ok: true, profileComplete: data.profileComplete === true };
    }
    return { ok: false, profileComplete: false };
  }, []);

  const verifyRomyCode = useCallback(async (code: string): Promise<{ ok: boolean; profileComplete: boolean }> => {
    const res = await fetch("/api/auth/verify-romy-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ code }),
    });
    if (res.ok) {
      const data = await res.json();
      setIsAuthenticated(true);
      setHouseholdName(data.householdName ?? null);
      setProfileComplete(data.profileComplete === true);
      return { ok: true, profileComplete: data.profileComplete === true };
    }
    return { ok: false, profileComplete: false };
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });
    setIsAuthenticated(false);
    setHouseholdName(null);
    setProfileComplete(false);
  }, []);

  return { isAuthenticated, isLoading, householdName, profileComplete, sendOtp, verifyOtp, sendOtpPhone, verifyOtpPhone, verifyRomyCode, logout, refreshProfile };
}
