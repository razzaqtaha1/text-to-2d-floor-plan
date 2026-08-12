import api, { extractError, truncate } from './client';

export const getMyFloorplans = async () => {
  const response = await api.get('/api/floorplans');
  return response.data;
};

export const manualSaveFloorplan = async (name, layoutData, id = null) => {
  if (!name || typeof name !== 'string') {
    throw new Error('Invalid plan name.');
  }
  try {
    const response = await api.post('/api/floorplans/manual-save', {
      id: id || null,
      name: truncate(name, 100),
      layout_data: layoutData,
    });
    return response.data;
  } catch (error) {
    throw new Error(extractError(error, 'Failed to save plan.'));
  }
};

export const deleteFloorplansBulk = async (planIds) => {
  if (!Array.isArray(planIds) || planIds.length === 0) return;
  const response = await api.delete('/api/floorplans/bulk', {
    data: { ids: planIds.slice(0, 50) },
  });
  return response.data;
};
