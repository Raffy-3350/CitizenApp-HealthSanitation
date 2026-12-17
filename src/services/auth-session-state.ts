export interface SessionStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

export interface SessionUserInput {
  email?: string;
  phone?: string;
  citizen_user_id?: number;
  user?: any;
  token?: string;
  healthToken?: string;
  isVerified?: boolean;
}

export interface AuthSessionStoreOptions {
  storageKey?: string;
  onClear?: () => void;
  onAfterClearStorage?: () => Promise<void> | void;
}

export function createAuthSessionStore(
  storage: SessionStorageAdapter,
  options: AuthSessionStoreOptions = {}
) {
  const storageKey = options.storageKey || 'civentral_auth_session';

  let explicitGuest = false;
  let currentUserEmail: string | null = null;
  let currentUserPhone: string | null = null;
  let currentUserId: number | null = null;
  let currentUserData: any = null;
  let authToken: string | null = null;
  let healthToken: string | null = null;
  let verified = false;
  let pendingVerification = false;

  function applyUserFields(data: SessionUserInput) {
    const incomingId = data.citizen_user_id ?? data.user?.citizen_user_id ?? null;
    if (incomingId && currentUserId && incomingId !== currentUserId) {
      authToken = null;
      healthToken = null;
      currentUserData = null;
      verified = false;
      options.onClear?.();
    }
    explicitGuest = false;
    if (data.email) currentUserEmail = data.email;
    if (data.phone) currentUserPhone = data.phone;
    if (data.citizen_user_id) currentUserId = data.citizen_user_id;
    if (data.token) authToken = data.token;
    if (data.healthToken) healthToken = data.healthToken;
    if (data.user) {
      currentUserData = data.user;
      if (data.user.email) currentUserEmail = data.user.email;
      if (data.user.mobile_number || data.user.phone) {
        currentUserPhone = data.user.mobile_number || data.user.phone;
      }
      if (data.user.citizen_user_id) currentUserId = data.user.citizen_user_id;
    }
  }

  function resetInMemory() {
    currentUserEmail = null;
    currentUserPhone = null;
    currentUserId = null;
    currentUserData = null;
    authToken = null;
    healthToken = null;
    verified = false;
    pendingVerification = false;
  }

  async function persistSession() {
    if (!verified) return;
    const session = {
      token: authToken,
      healthToken,
      email: currentUserEmail,
      phone: currentUserPhone,
      citizen_user_id: currentUserId,
      user: currentUserData,
      isVerified: true,
    };
    try {
      await storage.setItem(storageKey, JSON.stringify(session));
    } catch {
      // SecureStore unavailable: keep session in-memory only
    }
  }

  async function clearStoredSession() {
    try {
      await storage.deleteItem(storageKey);
    } catch {}
    try {
      await options.onAfterClearStorage?.();
    } catch {}
  }

  function hasAnyIdentity(): boolean {
    return Boolean(currentUserEmail || currentUserPhone || currentUserId);
  }

  function isGuestMode(): boolean {
    return explicitGuest || !hasAnyIdentity();
  }

  function isCitizenVerified(): boolean {
    return verified && !explicitGuest && hasAnyIdentity();
  }

  function isPendingVerification(): boolean {
    return pendingVerification && !verified && !explicitGuest && hasAnyIdentity();
  }

  function canAccessTabs(): boolean {
    return explicitGuest || isCitizenVerified();
  }

  function setGuestMode(guest: boolean) {
    explicitGuest = guest;
    if (guest) {
      resetInMemory();
      options.onClear?.();
      void clearStoredSession();
    }
  }

  function setPendingVerificationSession(data: SessionUserInput) {
    applyUserFields(data);
    verified = false;
    pendingVerification = true;
  }

  async function promoteToVerifiedSession(
    data?: SessionUserInput,
    opts?: { persist?: boolean }
  ) {
    if (data) {
      applyUserFields(data);
    }
    if (!hasAnyIdentity()) return;
    explicitGuest = false;
    verified = true;
    pendingVerification = false;
    if (opts?.persist === false) {
      await clearStoredSession();
      return;
    }
    await persistSession();
  }

  function setCurrentUser(data: SessionUserInput) {
    const incomingId = data.citizen_user_id ?? data.user?.citizen_user_id ?? null;
    const isSameVerifiedUser =
      verified &&
      data.isVerified !== false &&
      (!incomingId || !currentUserId || incomingId === currentUserId);

    if (data.isVerified === true || isSameVerifiedUser) {
      applyUserFields(data);
      verified = true;
      pendingVerification = false;
      void persistSession();
    } else {
      setPendingVerificationSession(data);
    }
  }

  function getCurrentUser() {
    const isGuestSession = isGuestMode();
    return {
      isGuest: isGuestSession,
      email: isGuestSession ? null : currentUserEmail,
      phone: isGuestSession ? null : currentUserPhone,
      citizen_user_id: isGuestSession ? null : currentUserId,
      user: isGuestSession ? null : currentUserData,
      isVerified: isCitizenVerified(),
    };
  }

  function getAuthToken(): string | null {
    return authToken;
  }

  function getHealthToken(): string | null {
    return isCitizenVerified() ? healthToken : null;
  }

  function clearCurrentUser() {
    explicitGuest = false;
    resetInMemory();
    options.onClear?.();
    void clearStoredSession();
  }

  async function loadStoredSession() {
    try {
      const raw = await storage.getItem(storageKey);
      if (!raw) return;
      const session = JSON.parse(raw);
      if (session?.isVerified !== true) {
        explicitGuest = false;
        resetInMemory();
        await clearStoredSession();
        return;
      }
      authToken = session.token || null;
      healthToken = session.healthToken || null;
      currentUserEmail = session.email || null;
      currentUserPhone = session.phone || null;
      currentUserId = session.citizen_user_id || null;
      currentUserData = session.user || null;
      explicitGuest = false;
      verified = true;
      pendingVerification = false;
    } catch {
      explicitGuest = false;
      resetInMemory();
    }
  }

  return {
    setGuestMode,
    isGuestMode,
    isCitizenVerified,
    isPendingVerification,
    canAccessTabs,
    setPendingVerificationSession,
    promoteToVerifiedSession,
    setCurrentUser,
    getCurrentUser,
    getAuthToken,
    getHealthToken,
    clearCurrentUser,
    persistSession,
    clearStoredSession,
    loadStoredSession,
  };
}
