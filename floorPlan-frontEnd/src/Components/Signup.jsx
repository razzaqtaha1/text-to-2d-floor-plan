import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Turnstile } from '@marsidev/react-turnstile';
import './Signup.css';
import { signupUser } from "../API/api";

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || 'YOUR_CLOUDFLARE_SITE_KEY';
const MAX_NAME_LEN = 120;

function SignUp() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const navigate = useNavigate();

  const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage("");
    setIsError(false);

    const trimmedName = username.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName || !trimmedEmail || !password || !confirmPassword) {
      setMessage("Please fill all fields.");
      setIsError(true);
      return;
    }

    if (trimmedName.length < 2 || trimmedName.length > MAX_NAME_LEN) {
      setMessage("Name must be 2-120 characters.");
      setIsError(true);
      return;
    }

    if (!EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > 255) {
      setMessage("Please enter a valid email address.");
      setIsError(true);
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      setIsError(true);
      return;
    }

    if (password.length < 8 || password.length > 128) {
      setMessage("Password must be 8-128 characters.");
      setIsError(true);
      return;
    }

    if (!strongPasswordRegex.test(password)) {
      setMessage("Password must include uppercase, lowercase, number, and special character.");
      setIsError(true);
      return;
    }

    setIsLoading(true);

    try {
      const result = await signupUser(trimmedName, trimmedEmail, password, confirmPassword, captchaToken);
      if (result.message && result.message.includes("check your email")) {
        setMessage("Account created! Please check your email to confirm before logging in.");
        setIsError(false);
      } else {
        setMessage("Account created successfully! Redirecting...");
        setIsError(false);
        setTimeout(() => navigate("/main"), 1000);
      }
    } catch (err) {
      const msg = typeof err?.message === 'string' ? err.message.slice(0, 200) : "Signup failed. Please try again.";
      
      if (err?.message?.includes("wait") || msg.includes("deleted") || msg.includes("recently")) {
        setMessage("This email was recently deleted. Please wait before creating a new account.");
        setIsError(true);
      } else {
        setMessage(msg);
        setIsError(true);
      }
      setCaptchaToken("");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="signup-container">
      <div className="signup-box">
        <h1 className="title">Create Your Account</h1>
        <p className="subtitle">Join our Architecture platform today</p>

        <form onSubmit={handleSubmit} className="form">
          <input
            type="text"
            placeholder="Full Name"
            value={username}
            onChange={(e) => setUsername(e.target.value.slice(0, MAX_NAME_LEN))}
            className="input"
            autoComplete="name"
            maxLength={MAX_NAME_LEN}
            disabled={isLoading}
          />
          <input
            type="email"
            placeholder="Email Address"
            value={email}
            onChange={(e) => setEmail(e.target.value.slice(0, 255))}
            className="input"
            autoComplete="email"
            disabled={isLoading}
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input"
            autoComplete="new-password"
            disabled={isLoading}
          />
          <input
            type="password"
            placeholder="Confirm Password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="input"
            autoComplete="new-password"
            disabled={isLoading}
          />

          <Turnstile
            siteKey={SITE_KEY}
            onSuccess={(token) => setCaptchaToken(token)}
            onExpire={() => setCaptchaToken("")}
            theme="light"
          />

          <button
            type="submit"
            className="btn"
            disabled={isLoading || !captchaToken}
          >
            {isLoading ? "Creating Account..." : "Sign Up"}
          </button>
        </form>

        {message && (
          <p className="message" style={{ color: isError ? '#ef4444' : '#10b981' }}>
            {message}
          </p>
        )}

        <p className="login-text">
          Already have an account? <Link to="/Login">Login</Link>
        </p>
      </div>
    </div>
  );
}

export default SignUp;