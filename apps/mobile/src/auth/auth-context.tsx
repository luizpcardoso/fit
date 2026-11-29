import { hasPendingLocalChanges } from '@/utils/pending-local-changes';
import { forgetRetainedLocalData, retainLocalData, settleRetainedLocalData } from '@/utils/local-data-retention';
import { confirmAction } from '@/components/app-dialog';
import { ApiClientError, createApiClient } from '@fit/api-client';
import type { AuthResponse, LoginInput, PublicUser, RegisterInput, UpdateProfileInput,UpdateSocialProfileInput } from '@fit/contracts';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';

const TOKEN_KEY = 'fit.auth.tokens';
type Tokens = { accessToken: string; refreshToken: string; user?: PublicUser };
const storage = {
  async get(): Promise<Tokens | null> {
    const value = Platform.OS === 'web' ? globalThis.localStorage?.getItem(TOKEN_KEY) : await SecureStore.getItemAsync(TOKEN_KEY);
    if (!value) return null;
    try { return JSON.parse(value) as Tokens; } catch { return null; }
  },
  async set(tokens: Tokens | null) {
    if (Platform.OS === 'web') { if (tokens) globalThis.localStorage?.setItem(TOKEN_KEY, JSON.stringify(tokens)); else globalThis.localStorage?.removeItem(TOKEN_KEY); return; }
    if (tokens) await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(tokens), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  },
};

type AuthValue = { user: PublicUser | null; loading: boolean; sessionExpired: boolean; welcomePending: boolean; finishWelcome(): void; login(input: LoginInput): Promise<void>; register(input: RegisterInput): Promise<void>; updateProfile(input: UpdateProfileInput): Promise<void>;updateSocialProfile(input:UpdateSocialProfileInput):Promise<void>; logout(): Promise<void> };
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<PublicUser | null>(null); const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  // Set only by a fresh registration in this app run; Início opens the first-access setup once and clears it.
  const [welcomePending, setWelcomePending] = useState(false);
  const finishWelcome = useCallback(() => setWelcomePending(false), []);
  // Involuntary end (refresh rejected): keep unsent local records for the same account and tell the person why.
  // The stored tokens carry the account, so the owner is known without reading React state.
  const expireSession = useCallback(async () => {
    const owner = (await storage.get())?.user?.id;
    if (owner) await retainLocalData(owner);
    await storage.set(null);
    // Startup can reach here twice (client refresh failure, then the 401 itself); only the first knows the owner.
    if (owner) setSessionExpired(true);
    setUser(null);
  }, []);
  const baseUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:3333';
  const client = useMemo(() => createApiClient({ baseUrl, getTokens: storage.get, saveTokens: async tokens => {
    if (tokens) await storage.set(tokens);
    else await expireSession();
  } }), [baseUrl, expireSession]);
  useEffect(() => {
    let active = true;
    void (async () => {
      const cached = await storage.get();
      try {
        const profile = await client.me();
        if (!active) return;
        const tokens = await storage.get();
        if (tokens) await storage.set({ ...tokens, user: profile });
        setUser(profile);
      } catch (cause) {
        if (!active) return;
        // Only a rejected session (401) signs out. Offline, rate limits and server errors keep the
        // account stored beside its credentials; the API still authorizes every sync.
        if (cause instanceof ApiClientError && cause.status === 401) await expireSession();
        else setUser(cached?.user ?? null);
      } finally { if (active) setLoading(false); }
    })().catch(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [client, expireSession]);
  const signIn = useCallback(async (response: AuthResponse) => {
    await settleRetainedLocalData(response.user.id);
    await storage.set(response); setSessionExpired(false); setUser(response.user);
  }, []);
  const login = useCallback(async (input: LoginInput) => { await signIn(await client.login(input)); }, [client, signIn]);
  const register = useCallback(async (input: RegisterInput) => { const response = await client.register(input); setWelcomePending(true); await signIn(response); }, [client, signIn]);
  const updateProfile = useCallback(async (input: UpdateProfileInput) => { setUser(await client.updateProfile(input)); }, [client]);
  const updateSocialProfile=useCallback(async(input:UpdateSocialProfileInput)=>{setUser(await client.updateSocialProfile(input))},[client]);
  const logout = useCallback(async () => {
    const pending = user ? await hasPendingLocalChanges(user.id) : false;
    if (!(await confirmAction(pending ? { title: 'Há registros só neste aparelho', message: 'Sincronize suas refeições e seu treino antes de sair. Se sair agora, os dados locais pendentes serão apagados deste aparelho.', confirmLabel: 'Sair e apagar dados locais', cancelLabel: 'Continuar no app', destructive: true } : { title: 'Sair da conta?', message: 'Você precisará entrar novamente com e-mail e senha neste aparelho.', confirmLabel: 'Sair da conta', cancelLabel: 'Continuar conectado' }))) return;
    try { await client.logout(); } catch { /* Local logout remains available without a connection. */ }
    finally { await forgetRetainedLocalData(); await storage.set(null); setSessionExpired(false); setWelcomePending(false); setUser(null); }
  }, [client, user]);
  return <AuthContext.Provider value={{ user, loading, sessionExpired, welcomePending, finishWelcome, login, register, updateProfile,updateSocialProfile, logout, api: client } as AuthValue & { api: typeof client }}>{children}</AuthContext.Provider>;
}
export function useAuth() { const value = useContext(AuthContext) as (AuthValue & { api: ReturnType<typeof createApiClient> }) | null; if (!value) throw new Error('useAuth deve ser usado dentro de AuthProvider.'); return value; }
