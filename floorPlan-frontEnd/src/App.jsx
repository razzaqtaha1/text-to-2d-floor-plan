import React from 'react';
import './App.css';
import { createBrowserRouter, RouterProvider, Navigate } from 'react-router-dom';
import api, { setSessionCookies } from './API/api';
import LandingPage from './Components/LandingPage';
import Login from './Components/Login';
import MainPage from './Components/MainPage';
import Signup from './Components/Signup';
import ForgotPassword from './Components/ForgotPassword';
import Reset from './Components/Reset';
import UpdatePassword from './Components/UpdatePassword';
import Maintenance from './Components/Maintenance';
import { AuthProvider, useAuth } from './AuthContext';
import { Analytics } from '@vercel/analytics/react';




const LoadingScreen = () => (
  <div className="loading-container">
    <div className="spinner"></div>
  </div>
);


const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  
  if (loading) {
    return <LoadingScreen />;
  }
  
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  
  return children;
};

const LandingPageRoute = () => {
  const { isAuthenticated, loading } = useAuth();
  
  if (loading) {
    return <LoadingScreen />;
  }
  
  if (isAuthenticated) {
    return <Navigate to="/main" replace />;
  }
  
  return <LandingPage />;
};

const router = createBrowserRouter([
  { path: "/", element: <LandingPageRoute /> },
  { path: "/login", element: <Login /> },
  { path: "/Sign", element: <Signup /> },
  { path: "/main", element: <ProtectedRoute><MainPage /></ProtectedRoute> },
  { path: "/Forgot", element: <ForgotPassword /> },
  { path: "/Reset", element: <Reset /> },
  { path: "/update-password", element: <UpdatePassword /> }
]);

function App() {
  if (import.meta.env.VITE_MAINTENANCE_MODE === 'true') {
    return <Maintenance />;
  }

  React.useEffect(() => {
    // Check if there is an auth-related hash in the URL (from Supabase email links)
    const hash = window.location.hash;
    
    if (hash && hash.includes('error=')) {
      const params = new URLSearchParams(hash.replace('#', '?'));
      const errorDescription = params.get('error_description');
      
      if (errorDescription && errorDescription.toLowerCase().includes('expired')) {
        // Assume the email provider's security scanner verified the link first
        window.history.replaceState(null, '', window.location.pathname);
        window.location.href = '/login?verified=true';
      } else if (errorDescription) {
        const message = decodeURIComponent(errorDescription.replace(/\+/g, ' '));
        window.history.replaceState(null, '', window.location.pathname);
        window.location.href = `/login?error=${encodeURIComponent(message)}`;
      } else {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }      else if (hash && (hash.includes('access_token=') || hash.includes('type=recovery') || hash.includes('type=signup'))) {
        const handleHashAuth = async () => {
          const params = new URLSearchParams(hash.replace('#', '?'));
          const accessToken = params.get('access_token');
          const refreshToken = params.get('refresh_token');
          const type = params.get('type');
          
          if (accessToken && refreshToken) {
            try {
              await setSessionCookies(accessToken, refreshToken);
              window.history.replaceState(null, '', window.location.pathname);
              if (type === 'recovery') {
                window.location.href = '/update-password';
              } else {
                window.location.href = '/main';
              }
            } catch (_) {
              window.history.replaceState(null, '', window.location.pathname);
              window.location.href = '/login?error=' + encodeURIComponent('Authentication failed. Please try logging in again.');
            }
          } else {
            window.history.replaceState(null, '', window.location.pathname);
            window.location.href = '/login?verified=true';
          }
        };
        handleHashAuth();
      }
  }, []);

  return (
    <AuthProvider>
      <div className="App">
        <RouterProvider router={router} />
        <Analytics />
      </div>
    </AuthProvider>
  );
}

export default App;