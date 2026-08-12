import React, { useState } from 'react';
import './Reset.css';
import { Link, useNavigate } from 'react-router-dom';
import { updatePasswordBackend } from '../API/api';

const ResetPassword = () => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (!password || !confirmPassword) {
      setError("Please fill out both fields.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
    if (!strongPasswordRegex.test(password)) {
      setError("Password must include uppercase, lowercase, number, and special character.");
      return;
    }

    setIsLoading(true);

    try {
      await updatePasswordBackend(password);
      setMessage("Password updated successfully! Redirecting to login...");
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      const msg = typeof err?.message === 'string' ? err.message.slice(0, 200) : "Failed to reset password. The link may have expired.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="rp-wrapper">
      <div className="rp-container">
        <div className="rp-left">
          <h1 className="rp-title">Reset Password</h1>
          <p className="rp-subtitle">
            Enter your new password below. Make sure it is strong and secure.
          </p>

          <form className="rp-form" onSubmit={handleSubmit}>
            <label className="rp-label">New Password</label>
            <input
              type="password"
              className="rp-input"
              placeholder="Enter new password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              disabled={isLoading}
            />

            <label className="rp-label">Confirm Password</label>
            <input
              type="password"
              className="rp-input"
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              disabled={isLoading}
            />

            {error && <div style={{ color: '#ef4444', fontSize: '14px', marginBottom: '10px' }}>{error}</div>}
            {message && <div style={{ color: '#10b981', fontSize: '14px', marginBottom: '10px' }}>{message}</div>}

            <button
              type="submit"
              className="rp-btn"
              disabled={isLoading}
              style={{ opacity: isLoading ? 0.7 : 1, cursor: isLoading ? 'not-allowed' : 'pointer' }}
            >
              {isLoading ? "Updating..." : "Reset Password"}
            </button>

            <p className="rp-login-text">
              Remember your password? <Link to="/login" className="rp-login-link">Back to Login</Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;