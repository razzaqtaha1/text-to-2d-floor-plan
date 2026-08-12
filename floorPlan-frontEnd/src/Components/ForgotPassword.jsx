import React, { useState, useRef } from 'react';
import './Forgot.css';
import { Link } from 'react-router-dom';
import { forgotPassword } from '../API/api';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const RATE_LIMIT_MS = 5000;

const isValidEmail = (email) => {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  return trimmed.length > 0 && trimmed.length <= 254 && EMAIL_REGEX.test(trimmed);
};

const ForgotPassword = ({ csrfToken }) => {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const lastSubmitRef = useRef(0);

  const handleSubmit = async (e) => {
    e.preventDefault();

    setMessage('');
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    const now = Date.now();
    if (now - lastSubmitRef.current < RATE_LIMIT_MS) {
      setError("Please wait a few seconds before trying again.");
      return;
    }
    lastSubmitRef.current = now;

    setIsLoading(true);

    try {
      await forgotPassword(trimmedEmail, csrfToken);
      setMessage("Success! Check your email inbox for the reset link.");
      setEmail('');
    } catch (err) {
      const safeMessage = typeof err?.message === 'string' 
        ? err.message.slice(0, 200) 
        : "An error occurred. Please try again.";
      setError(safeMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fp-wrapper">
      <div className="fp-container">
        <div className="fp-left">
          <h1 className="fp-title">Forgot Password?</h1>
          <p className="fp-subtitle">
            Enter your email and we'll send you a link to reset your password.
          </p>

          <form className="fp-form" onSubmit={handleSubmit} noValidate>
            <label className="fp-label">Email</label>
            <input
              type="email"
              className="fp-input"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              disabled={isLoading}
            />

            {error && (
              <div style={{ color: '#ef4444', fontSize: '14px', marginBottom: '10px' }}>
                {error}
              </div>
            )}
            {message && (
              <div style={{ color: '#10b981', fontSize: '14px', marginBottom: '10px' }}>
                {message}
              </div>
            )}

            <button
              type="submit"
              className="fp-btn"
              disabled={isLoading}
              style={{ opacity: isLoading ? 0.7 : 1, cursor: isLoading ? 'not-allowed' : 'pointer' }}
            >
              {isLoading ? "Sending..." : "Send Reset Link"}
            </button>

            <p className="fp-login-text">
              Remember your password? <Link to="/login" className="fp-login-link">Back to Login</Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;