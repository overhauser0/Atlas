// atlas-server/src/controllers/error.controller.ts

import { Context } from 'hono';
import { ZodError } from 'zod';
import * as notificationService from '../services/notification.service';
import { AppError } from '../utils/app-error';

export const handleServerError = async (error: Error, c: Context) => {
  if (error instanceof AppError) {
    if (error.status >= 500) {
      console.error(`[Server Error] ${c.req.method} ${c.req.path}:`, error);
    }
    return c.json(
      {
        success: false,
        ...(error.code ? { code: error.code } : {}),
        error: error.message,
        message: error.message,
      },
      error.status,
    );
  }

  if (error instanceof ZodError) {
    return c.json(
      {
        success: false,
        code: 'INVALID_REQUEST',
        error: 'Invalid request payload',
        message: 'Invalid request payload',
        errors: error.flatten(),
      },
      400,
    );
  }

  if (error instanceof SyntaxError) {
    return c.json(
      {
        success: false,
        code: 'INVALID_REQUEST',
        error: 'Invalid JSON payload',
        message: 'Invalid JSON payload',
      },
      400,
    );
  }

  console.error(`[Server Error] ${c.req.method} ${c.req.path}:`, error);

  try {
    await notificationService.archiveServerError(error);
  } catch (archiveError) {
    console.warn('Failed to archive error notification', archiveError);
  }

  return c.json(
    {
      success: false,
      error: 'Internal Server Error',
      message: 'Internal Server Error',
    },
    500,
  );
};
