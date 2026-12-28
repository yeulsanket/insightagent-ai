import { createContext, useCallback, useContext, useEffect, useMemo, useState, } from 'react';
import { api } from '../lib/api';
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const refreshUser = useCallback(async () => {
        try {
            const { data } = await api.get('/auth/me');
            setUser(data.data.user);
        }
        catch {
            setUser(null);
        }
    }, []);
    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const { data } = await api.get('/auth/me');
                if (active)
                    setUser(data.data.user);
            }
            catch {
                if (active)
                    setUser(null);
            }
            finally {
                if (active)
                    setLoading(false);
            }
        })();
        return () => {
            active = false;
        };
    }, []);
    const login = useCallback(async (email, password) => {
        const { data } = await api.post('/auth/login', {
            email,
            password,
        });
        setUser(data.data.user);
        return data.data.user;
    }, []);
    const register = useCallback(async (name, email, password) => {
        const { data } = await api.post('/auth/register', {
            name,
            email,
            password,
        });
        setUser(data.data.user);
        return data.data.user;
    }, []);
    const logout = useCallback(async () => {
        try {
            await api.post('/auth/logout');
        }
        finally {
            setUser(null);
        }
    }, []);
    const value = useMemo(() => ({
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshUser,
    }), [user, loading, login, register, logout, refreshUser]);
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth must be used inside an AuthProvider');
    }
    return ctx;
}
