import api, { extractError, truncate } from './client';

export const submitAppReview = async (rating, text) => {
  if (typeof rating !== 'number' || rating < 1 || rating > 5) {
    throw new Error('Invalid rating.');
  }
  try {
    const response = await api.post('/api/reviews', {
      rating,
      text: truncate(text, 1000),
    });
    return response.data;
  } catch (error) {
    throw new Error(extractError(error, 'Failed to submit review.'));
  }
};

export const getPublicReviews = async () => {
  const response = await api.get('/api/reviews/public');
  return response.data.data || response.data;
};
