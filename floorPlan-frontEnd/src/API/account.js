import api from './client';

export const deleteMyAccount = async () => {
  const response = await api.delete('/api/users/me');
  return response.data;
};

export const joinWaitlist = async () => {
  const response = await api.post('/api/waitlist');
  return response.data;
};
