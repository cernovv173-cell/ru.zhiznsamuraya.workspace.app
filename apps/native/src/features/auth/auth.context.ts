import { createContext } from "react";

export type AuthStage = "loading" | "login" | "pin-setup" | "locked" | "ready";

export type AuthContextValue = {
  stage: AuthStage;
  username: string | null;
  token: string | null;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
  error: string | null;
  clearError: () => void;
  login: (username: string, password: string) => Promise<void>;
  finishPinSetup: (pin: string) => Promise<void>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithBiometrics: () => Promise<boolean>;
  setBiometricsEnabled: (enabled: boolean) => Promise<void>;
  lockNow: () => void;
  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
