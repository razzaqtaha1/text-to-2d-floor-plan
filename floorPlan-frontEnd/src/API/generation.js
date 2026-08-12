import api, { extractError, truncate } from './client';

const POLL_INTERVAL_MS = 2000;
const MAX_POLL_ATTEMPTS = 90;

async function pollJobStatus(url, onProgress, timeoutMessage) {
  for (let attempts = 0; attempts < MAX_POLL_ATTEMPTS; attempts += 1) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));

    try {
      const statusRes = await api.get(url);
      const status = statusRes.data;

      if (onProgress) onProgress(status.status);

      if (status.status === 'completed') {
        return status.result;
      }
      if (status.status === 'failed') {
        throw new Error(status.error || 'Generation failed');
      }
    } catch (_) {
      // Polling can briefly fail while the job is still settling; keep trying.
    }
  }

  throw new Error(timeoutMessage);
}

export const generateFloorplanLLM = async (promptText, currentLayout = null, plotSize = 5, onProgress = null) => {
  try {
    const response = await api.post('/api/generate-llm', {
      promptText: truncate(promptText, 500),
      plotSize: typeof plotSize === 'number' && plotSize > 0 ? plotSize : 5,
      layoutData: Array.isArray(currentLayout) ? currentLayout : null,
    });

    if (response.data?.job_id) {
      const result = await pollJobStatus(
        `/api/generate-llm/status/${response.data.job_id}`,
        onProgress,
        'Generation timed out. Please try again.',
      );
      return { layout: result };
    }

    return response.data;
  } catch (error) {
    const message = extractError(error, 'Failed to generate floorplan.');
    const err = new Error(message);
    err.status = error.response?.status;
    throw err;
  }
};

export const generateFloorplanModal = async (promptText) => {
  try {
    const response = await api.post('/api/generate-images', {
      promptText: truncate(promptText, 500),
    });
    return response.data;
  } catch (error) {
    const message = extractError(error, 'Image generation service is offline.');
    const err = new Error(message);
    err.status = error.response?.status;
    throw err;
  }
};

const MAX_MB = 5;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const digitizeFloorplanImage = async (file, onProgress = null) => {
  if (!file || !(file instanceof File)) {
    throw new Error('Invalid file.');
  }
  if (file.size > MAX_MB * 1024 * 1024) {
    throw new Error(`File too large. Please upload an image under ${MAX_MB} MB.`);
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Invalid file type. Please upload a JPEG, PNG, or WebP image.');
  }

  const formData = new FormData();
  formData.append('file', file);

  try {
    const response = await api.post('/api/digitize-image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });

    if (response.data?.job_id) {
      const result = await pollJobStatus(
        `/api/digitize-image/status/${response.data.job_id}`,
        onProgress,
        'Digitization timed out. Please try again.',
      );
      return { layout: result };
    }

    return response.data;
  } catch (error) {
    const message = extractError(error, 'Failed to process the image.');
    const err = new Error(message);
    err.status = error.response?.status;
    throw err;
  }
};
