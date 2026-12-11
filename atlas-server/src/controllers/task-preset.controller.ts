// atlas-server/src/controllers/task-preset.controller.ts

import { Context } from 'hono';
import * as taskPresetService from '../services/task-preset.service';

export const getTaskPresets = async (c: Context) => {
  return c.json({ presets: await taskPresetService.getTaskPresets() }, 200);
};

export const getTaskPreset = async (c: Context) => {
  return c.json(
    { preset: await taskPresetService.getTaskPreset(c.req.param('id') || '') },
    200,
  );
};

export const createTaskPreset = async (c: Context) => {
  const preset = await taskPresetService.createTaskPreset(await c.req.json());
  return c.json({ preset }, 201);
};

export const updateTaskPreset = async (c: Context) => {
  const preset = await taskPresetService.updateTaskPreset(
    c.req.param('id') || '',
    await c.req.json(),
  );
  return c.json({ preset }, 200);
};

export const deleteTaskPreset = async (c: Context) => {
  await taskPresetService.deleteTaskPreset(c.req.param('id') || '');
  return c.json({ success: true }, 200);
};

export const applyTaskPreset = async (c: Context) => {
  const result = await taskPresetService.applyTaskPreset(
    c.req.param('id') || '',
    await c.req.json(),
  );
  return c.json(result, 201);
};
