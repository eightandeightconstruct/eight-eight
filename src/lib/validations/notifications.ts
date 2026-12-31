import { z } from 'zod';

export const setNotificationReadSchema = z.object({
  id: z.string().uuid(),
  isRead: z.boolean(),
});

export const deleteNotificationSchema = z.object({
  id: z.string().uuid(),
});