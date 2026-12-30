import { z } from 'zod';

export const updateContactStatusSchema = z.object({
  id: z.uuid({ error: 'Invalid inquiry identifier.' }),
  status: z.enum(['new', 'reviewed', 'archived']),
});

export const updateQuotationStatusSchema = z.object({
  id: z.uuid({ error: 'Invalid quotation request identifier.' }),
  status: z.enum(['new', 'reviewing', 'quoted', 'closed']),
});