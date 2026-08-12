import React, { useState } from 'react';
import './Forgot.css';
import { useNavigate } from 'react-router-dom';
import { updatePasswordBackend } from '../API/api';

const UpdatePassword = () => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

  const handleUpdate = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (password.length < 8 || password.length > 128) {
      setError("Password must be 8-128 characters.");
      return;
    }

    if (!strongPasswordRegex.test(password)) {
      setError("Password must include uppercase, lowercase, number, and special character.");
      return;
    }

    setIsLoading(true);

    try {
      await updatePasswordBackend(password);
      setMessage("Password updated successfully! Redirecting...");
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      const msg = typeof err?.message === 'string' ? err.message.slice(0, 200) : "Failed to update password.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fp-wrapper">
      <div className="fp-container">
        <div className="fp-left">
          <h1 className="fp-title">Set New Password</h1>
          <p className="fp-subtitle">Enter a strong new password below to secure your account.</p>

          <form className="fp-form" onSubmit={handleUpdate}>
            <label className="fp-label">New Password</label>
            <input
              type="password"
              className="fp-input"
              placeholder="Enter new password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              disabled={isLoading}
              required
            />

            <label className="fp-label">Confirm Password</label>
            <input
              type="password"
              className="fp-input"
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              disabled={isLoading}
              required
            />

            {error && <div style={{ color: '#ef4444', fontSize: '14px', marginBottom: '10px' }}>{error}</div>}
            {message && <div style={{ color: '#10b981', fontSize: '14px', marginBottom: '10px' }}>{message}</div>}

            <button
              type="submit"
              className="fp-btn"
              disabled={isLoading}
              style={{ opacity: isLoading ? 0.7 : 1, cursor: isLoading ? 'not-allowed' : 'pointer' }}
            >
              {isLoading ? "Updating..." : "Update Password"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default UpdatePassword;