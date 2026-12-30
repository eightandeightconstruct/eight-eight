import { z } from 'zod';

export const contactInquirySchema = z.object({
  fullName: z.string().trim().min(2, { error: 'Enter your full name.' }).max(120),
  email: z.email({ error: 'Enter a valid email address.' }),
  phone: z.string().trim().max(40, { error: 'Phone number is too long.' }),
  subject: z.string().trim().min(3, { error: 'Enter a subject.' }).max(160),
  message: z
    .string()
    .trim()
    .min(10, { error: 'Please share at least 10 characters about your inquiry.' })
    .max(2500),
});

export type ContactInquiryValues = z.infer<typeof contactInquirySchema>;

export const quotationRequestSchema = z.object({
  fullName: z.string().trim().min(2, { error: 'Enter your full name.' }).max(120),
  company: z.string().trim().max(140),
  email: z.email({ error: 'Enter a valid email address.' }),
  phone: z.string().trim().min(7, { error: 'Enter a reachable phone number.' }).max(40),
  serviceCategory: z.string().trim().min(1, { error: 'Select a service category.' }),
  projectLocation: z.string().trim().min(2, { error: 'Enter the project location.' }).max(160),
  estimatedBudget: z.string().trim().max(80),
  targetTimeline: z.string().trim().max(80),
  projectScope: z
    .string()
    .trim()
    .min(20, { error: 'Provide at least 20 characters describing your project scope.' })
    .max(4000),
});

export type QuotationRequestValues = z.infer<typeof quotationRequestSchema>;