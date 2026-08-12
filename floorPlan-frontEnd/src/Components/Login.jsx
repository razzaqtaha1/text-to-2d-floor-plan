import React, { useState } from 'react';
import './Login.css';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Turnstile } from '@marsidev/react-turnstile';
import { useAuth } from '../AuthContext';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || 'YOUR_CLOUDFLARE_SITE_KEY';

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaKey, setCaptchaKey] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  React.useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('verified') === 'true') {
      setMessage("Email successfully verified! Please log in to continue.");
    } else if (params.get('error')) {
      setMessage(params.get('error'));
    }
    // Clean up the URL visually without reloading
    window.history.replaceState(null, '', '/login');
  }, [location]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setMessage("");

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setMessage("Email and password are required.");
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setMessage("Please enter a valid email address.");
      return;
    }

    setIsLoading(true);
    try {
      await login(trimmedEmail, password, captchaToken);
      setMessage("Login successful!");
      setTimeout(() => navigate("/main"), 800);
    } catch (err) {
      const msg = typeof err?.message === 'string' ? err.message.slice(0, 200) : "Login failed. Please try again.";
      setMessage(msg);
      setCaptchaToken("");
      setCaptchaKey(prev => prev + 1);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="Login_comp">
      <div className="login">
        <div className="log-content">
          <h1>Login</h1>
          <form onSubmit={handleLogin} className="info">
            <label>Email</label>
            <input
              type="email"
              placeholder="Type your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              disabled={isLoading}
            />
            <label>Password</label>
            <input
              type="password"
              placeholder="Type your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              disabled={isLoading}
            />

            <Turnstile
              key={captchaKey}
              siteKey={SITE_KEY}
              onSuccess={(token) => setCaptchaToken(token)}
              onExpire={() => setCaptchaToken("")}
              theme="light"
              options={{ size: 'compact' }}
            />

            <div className="extra-links">
              <Link to="/Forgot">Forgot Password?</Link>
            </div>
            <button type="submit" className="btn-primary" disabled={isLoading || !captchaToken}>
              {isLoading ? "Logging in..." : "Login"}
            </button>
            {message && (
              <p className={`message ${message.includes('successful') ? 'success' : 'error'}`}>
                {message}
              </p>
            )}

            <div className="signup-module">
              <span>Don't have an account?</span>
              <Link to="/Sign">Create Account</Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Login;