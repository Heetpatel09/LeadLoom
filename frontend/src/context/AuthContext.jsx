import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.js';
const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => JSON.parse(localStorage.getItem('leadloom-session') || 'null'));
  const [loading, setLoading] = useState(true);
  useEffect(() => { (async () => { if (!session?.token) { setLoading(false); return; } try { const data = await api('/auth/me', { token: session.token }); setSession((old) => ({ ...old, user: data.user })); } catch { localStorage.removeItem('leadloom-session'); setSession(null); } finally { setLoading(false); } })(); }, []);
  const login = async (email, password) => { const data = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }); localStorage.setItem('leadloom-session', JSON.stringify(data)); setSession(data); };
  const logout = () => { localStorage.removeItem('leadloom-session'); setSession(null); };
  const updateUser = (user) => { const next = { ...session, user }; localStorage.setItem('leadloom-session', JSON.stringify(next)); setSession(next); };
  return <AuthContext.Provider value={{ session, user: session?.user, loading, login, logout, updateUser }}>{children}</AuthContext.Provider>;
}
