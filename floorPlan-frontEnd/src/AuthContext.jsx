import { createContext, useContext, useState, useEffect } from 'react';
import api, { loginUser } from './API/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    let mounted = true;
    
    const checkAuth = async () => {
      if (!mounted) return;
      try {
        const res = await api.get('/api/users/me');
        if (mounted) {
          setUser(res.data);
          setIsAuthenticated(true);
        }
      } catch {
        if (mounted) {
          setUser(null);
          setIsAuthenticated(false);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    checkAuth();

    return () => {
      mounted = false;
    };
  }, []);

  const login = async (email, password, captchaToken) => {
    const result = await loginUser(email, password, captchaToken);
    if (!result.user) {
      throw new Error('Login failed: No user data returned');
    }
    setUser(result.user);
    setIsAuthenticated(true);
  };

  const logout = async () => {
    try {
      await api.post('/api/logout');
    } catch (_) {}
    
    setUser(null);
    setIsAuthenticated(false);
    setLoading(true);
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.location.href = '/';
  };

  return (
    <AuthContext.Provider value={{ user, setUser, login, logout, loading, isAuthenticated }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);