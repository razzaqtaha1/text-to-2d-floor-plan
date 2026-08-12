import api, { extractError } from './client';

export const signupUser = async (fullName, email, password, confirmPassword, captchaToken = '') => {
  try {
    const response = await api.post('/api/signup', {
      full_name: fullName.trim(),
      email: email.trim().toLowerCase(),
      password,
      confirm_password: confirmPassword,
      captchaToken,
    });
    return response.data;
  } catch (error) {
    throw new Error(extractError(error, 'Signup failed. Please try again.'));
  }
};

export const loginUser = async (email, password, captchaToken = '') => {
  try {
    const response = await api.post('/api/login', {
      email: email.trim().toLowerCase(),
      password,
      captchaToken,
    });
    return response.data;
  } catch (error) {
    throw new Error(extractError(error, 'Invalid email or password.'));
  }
};

export const logoutUser = async () => {
  try {
    await api.post('/api/logout');
  } catch (_) {}
  localStorage.clear();
  sessionStorage.clear();
  window.location.replace('/login');
};

export const initiateGoogleLogin = () => {
  const allowedOrigins = (import.meta.env.VITE_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const target = api.defaults.baseURL;
  if (allowedOrigins.length > 0 && !allowedOrigins.includes(target)) {
    throw new Error('Invalid API configuration');
  }
  window.location.href = `${target}/api/auth/google`;
};

export const getCurrentUser = async () => {
  const response = await api.get('/api/users/me');
  return response.data;
};

export const updatePasswordBackend = async (newPassword) => {
  try {
    const response = await api.post('/api/users/update-password', { password: newPassword });
    return response.data;
  } catch (error) {
    throw new Error(extractError(error, 'Failed to update password.'));
  }
};

export const forgotPassword = async (email) => {
  try {
    const response = await api.post('/api/forgot-password', { email: email.trim().toLowerCase() });
    return response.data;
  } catch (error) {
    throw new Error(extractError(error, 'Failed to send reset link.'));
  }
};

export const setSessionCookies = async (accessToken, refreshToken) => {
  const response = await api.post('/api/set-session', {
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  return response.data;
};
