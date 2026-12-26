import * as Crypto from "expo-crypto";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, Platform } from "react-native";

import { AuthContext } from "@/features/auth/auth.context";
import type { AuthContextValue, AuthStage } from "@/features/auth/auth.context";
import { apiRequest, isUnauthorized } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
type SessionResponse = { authenticated: true; username: string };
type LoginResponse = SessionResponse & { accessToken: string };
type PinRecord = { salt: string; digest: string };

const TOKEN_KEY = "samurai.native.session";
const USERNAME_KEY = "samurai.native.username";
const PIN_KEY = "samurai.native.local-pin";
const BIOMETRIC_KEY = "samurai.native.biometrics";
const FAILURES_KEY = "samurai.native.pin-failures";
const BLOCKED_UNTIL_KEY = "samurai.native.pin-blocked-until";

const bytesToHex = (bytes: Uint8Array) =>
  Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");

const digestPin = (salt: string, pin: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);

const responseMessage = (error: unknown) => {
  if (error instanceof Error && error.message) return error.message;
  return "Не удалось выполнить вход. Проверьте подключение и попробуйте снова.";
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const router = useRouter();
  const pathname = usePathname();
  const [stage, setStage] = useState<AuthStage>(() =>
    Platform.OS === "web" ? "login" : "loading",
  );
  const [username, setUsername] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS === "web") return;

    let active = true;
    void (async () => {
      try {
        const [savedToken, savedUsername, pinRecord, biometricChoice] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_KEY),
          SecureStore.getItemAsync(USERNAME_KEY),
          SecureStore.getItemAsync(PIN_KEY),
          SecureStore.getItemAsync(BIOMETRIC_KEY),
        ]);
        const [hasHardware, isEnrolled] = await Promise.all([
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
        ]);
        if (!active) return;
        setBiometricAvailable(hasHardware && isEnrolled);
        setBiometricEnabled(biometricChoice === "enabled" && hasHardware && isEnrolled);
        if (!savedToken) {
          setStage("login");
          return;
        }
        setToken(savedToken);
        setUsername(savedUsername);
        setStage(pinRecord ? "locked" : "pin-setup");
      } catch {
        if (active) setStage("login");
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === "web" || stage !== "ready") return;
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") setStage("locked");
    });
    return () => subscription.remove();
  }, [stage]);

  const validateSession = useCallback(async (accessToken: string) => {
    await apiRequest<SessionResponse>("/api/auth/session", accessToken);
  }, []);

  const login = useCallback(async (loginName: string, password: string) => {
    setError(null);
    try {
      const result = await apiRequest<LoginResponse>("/api/auth/mobile/login", null, {
        method: "POST",
        body: { username: loginName.trim(), password },
      });
      setToken(result.accessToken);
      setUsername(result.username);
      if (Platform.OS !== "web") {
        await Promise.all([
          SecureStore.setItemAsync(TOKEN_KEY, result.accessToken),
          SecureStore.setItemAsync(USERNAME_KEY, result.username),
        ]);
        const pinRecord = await SecureStore.getItemAsync(PIN_KEY);
        setStage(pinRecord ? "ready" : "pin-setup");
      } else {
        setStage("ready");
      }
      setError(null);
      await queryClient.invalidateQueries();
    } catch (cause) {
      setError(responseMessage(cause));
      throw cause;
    }
  }, []);

  const finishPinSetup = useCallback(
    async (pin: string) => {
      if (!token) throw new Error("Войдите в аккаунт, чтобы включить защиту PIN-кодом.");
      const salt = bytesToHex(await Crypto.getRandomBytesAsync(16));
      const record: PinRecord = { salt, digest: await digestPin(salt, pin) };
      await SecureStore.setItemAsync(PIN_KEY, JSON.stringify(record));
      await SecureStore.deleteItemAsync(FAILURES_KEY);
      await SecureStore.deleteItemAsync(BLOCKED_UNTIL_KEY);
      setError(null);
      setStage("ready");
    },
    [token],
  );

  const signOut = useCallback(async () => {
    if (Platform.OS !== "web") {
      await Promise.all([
        SecureStore.deleteItemAsync(TOKEN_KEY),
        SecureStore.deleteItemAsync(USERNAME_KEY),
        SecureStore.deleteItemAsync(PIN_KEY),
        SecureStore.deleteItemAsync(BIOMETRIC_KEY),
        SecureStore.deleteItemAsync(FAILURES_KEY),
        SecureStore.deleteItemAsync(BLOCKED_UNTIL_KEY),
      ]);
    }
    setToken(null);
    setUsername(null);
    setBiometricEnabled(false);
    setError(null);
    setStage("login");
    queryClient.clear();
    if (pathname !== "/") router.replace("/");
  }, [pathname, router]);

  const unlockAfterLocalCheck = useCallback(async () => {
    if (!token) {
      setStage("login");
      return false;
    }
    try {
      await validateSession(token);
      setError(null);
      setStage("ready");
      return true;
    } catch (cause) {
      if (isUnauthorized(cause)) {
        await signOut();
        setError("Срок входа закончился. Войдите по паролю ещё раз.");
        return false;
      }
      setError(responseMessage(cause));
      return false;
    }
  }, [signOut, token, validateSession]);

  const unlockWithPin = useCallback(
    async (pin: string) => {
      if (Platform.OS === "web") return false;
      const blockedUntil = Number((await SecureStore.getItemAsync(BLOCKED_UNTIL_KEY)) ?? "0");
      if (blockedUntil > Date.now()) {
        setError(`Подождите ${Math.ceil((blockedUntil - Date.now()) / 1000)} сек. и попробуйте снова.`);
        return false;
      }
      const value = await SecureStore.getItemAsync(PIN_KEY);
      if (!value) {
        setStage("pin-setup");
        return false;
      }
      const record = JSON.parse(value) as PinRecord;
      if ((await digestPin(record.salt, pin)) !== record.digest) {
        const previousFailures = Number((await SecureStore.getItemAsync(FAILURES_KEY)) ?? "0");
        const failures = previousFailures + 1;
        const delay = failures < 5 ? 0 : Math.min(300_000, 5_000 * 2 ** Math.min(failures - 5, 6));
        await SecureStore.setItemAsync(FAILURES_KEY, String(failures));
        if (delay > 0) {
          await SecureStore.setItemAsync(BLOCKED_UNTIL_KEY, String(Date.now() + delay));
        }
        setError(delay ? "Слишком много попыток. Защита временно приостановила ввод." : "PIN-код не подошёл.");
        return false;
      }
      await SecureStore.deleteItemAsync(FAILURES_KEY);
      await SecureStore.deleteItemAsync(BLOCKED_UNTIL_KEY);
      return unlockAfterLocalCheck();
    },
    [unlockAfterLocalCheck],
  );

  const unlockWithBiometrics = useCallback(async () => {
    if (!biometricEnabled || !biometricAvailable) return false;
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Разблокировать рабочую зону",
        cancelLabel: "Ввести PIN",
      });
      if (!result.success) return false;
      return unlockAfterLocalCheck();
    } catch (cause) {
      setError(responseMessage(cause));
      return false;
    }
  }, [biometricAvailable, biometricEnabled, unlockAfterLocalCheck]);

  const setBiometricsEnabled = useCallback(
    async (enabled: boolean) => {
      if (Platform.OS === "web") throw new Error("Биометрическая защита настраивается в установленном приложении.");
      if (enabled && !biometricAvailable) {
        throw new Error("На устройстве не найдена настроенная биометрия.");
      }
      await SecureStore.setItemAsync(BIOMETRIC_KEY, enabled ? "enabled" : "disabled");
      setBiometricEnabled(enabled);
    },
    [biometricAvailable],
  );

  const lockNow = useCallback(() => {
    if (Platform.OS !== "web") setStage("locked");
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      stage,
      username,
      token,
      biometricAvailable,
      biometricEnabled,
      error,
      clearError: () => setError(null),
      login,
      finishPinSetup,
      unlockWithPin,
      unlockWithBiometrics,
      setBiometricsEnabled,
      lockNow,
      signOut,
    }),
    [
      biometricAvailable,
      biometricEnabled,
      error,
      finishPinSetup,
      login,
      lockNow,
      setBiometricsEnabled,
      signOut,
      stage,
      token,
      unlockWithBiometrics,
      unlockWithPin,
      username,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
