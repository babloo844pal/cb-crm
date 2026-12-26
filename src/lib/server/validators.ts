import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const phoneRegex = /^[+0-9()\-\s]{7,24}$/;
const codeRegex = /^[A-Z0-9_-]{2,32}$/;

export const sessionLoginSchema = z
  .object({
    idToken: z.string().min(20).max(8192),
  })
  .strict();

export const serviceTypeSchema = z.enum(['BURIAL', 'CREMATION']);

export const createLocationSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(codeRegex, 'Code must be 2-32 uppercase alphanumeric/hyphen/underscore chars'),
    address: z.string().trim().min(4).max(400),
    phone: z.string().trim().regex(phoneRegex, 'Invalid phone number format'),
    totalPlots: z.coerce.number().int().min(0).max(100_000),
    supportedServices: z.array(serviceTypeSchema).min(1).max(2),
  })
  .strict();

export const updateLocationSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(codeRegex, 'Code must be 2-32 uppercase alphanumeric/hyphen/underscore chars'),
    address: z.string().trim().min(4).max(400),
    phone: z.string().trim().regex(phoneRegex, 'Invalid phone number format'),
    totalPlots: z.coerce.number().int().min(0).max(100_000),
    occupiedPlots: z.coerce.number().int().min(0).max(100_000),
    supportedServices: z.array(serviceTypeSchema).min(1).max(2),
  })
  .strict()
  .refine((data) => !data.supportedServices.includes('BURIAL') || data.occupiedPlots <= data.totalPlots, {
    message: 'Occupied plots cannot exceed total plots',
    path: ['occupiedPlots'],
  });

export const serviceCategorySchema = z.enum([
  'BURIAL',
  'CREMATION',
  'NAME_PLATE',
  'MAINTENANCE',
  'ADDON',
]);

export const createServiceSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().min(2).max(500),
    price: z.coerce.number().int().min(0).max(10_000_000),
    category: serviceCategorySchema,
    isSubscription: z.boolean().optional().default(false),
    subscriptionYears: z.coerce.number().int().min(1).max(20).optional(),
    effectiveFrom: z.string().regex(isoDateRegex).optional(),
    effectiveTo: z.string().regex(isoDateRegex).optional(),
  })
  .strict();

export const updateServiceSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().min(2).max(500),
    price: z.coerce.number().int().min(0).max(10_000_000),
    category: serviceCategorySchema,
    isSubscription: z.boolean().optional(),
    subscriptionYears: z.coerce.number().int().min(1).max(20).nullable().optional(),
    active: z.boolean(),
    effectiveFrom: z.string().regex(isoDateRegex).optional(),
    effectiveTo: z.string().regex(isoDateRegex).optional(),
  })
  .strict();

export const comboCategorySchema = z.enum(['BURIAL', 'CREMATION', 'ALL']);

export const createComboSchema = z
  .object({
    packageName: z.string().trim().min(2).max(180),
    description: z.string().trim().min(2).max(600),
    bundledServiceIds: z.array(z.string().trim().min(1).max(64)).min(1).max(25),
    comboPrice: z.coerce.number().int().min(0).max(10_000_000),
    category: comboCategorySchema.optional(),
    effectiveFrom: z.string().regex(isoDateRegex).optional(),
    effectiveTo: z.string().regex(isoDateRegex).optional(),
  })
  .strict();

export const updateComboSchema = z
  .object({
    packageName: z.string().trim().min(2).max(180),
    description: z.string().trim().min(2).max(600),
    bundledServiceIds: z.array(z.string().trim().min(1).max(64)).min(1).max(25),
    comboPrice: z.coerce.number().int().min(0).max(10_000_000),
    category: comboCategorySchema.optional(),
    active: z.boolean(),
    effectiveFrom: z.string().regex(isoDateRegex).optional(),
    effectiveTo: z.string().regex(isoDateRegex).optional(),
  })
  .strict();

export const createBookingSchema = z
  .object({
    locationId: z.string().trim().min(1).max(64),
    serviceType: serviceTypeSchema,
    customerName: z.string().trim().min(2).max(160),
    customerPhone: z.string().trim().regex(phoneRegex, 'Invalid customer phone number'),
    whatsappNumber: z
      .string()
      .trim()
      .regex(phoneRegex, 'Invalid WhatsApp phone number')
      .optional()
      .or(z.literal('')),
    address: z.string().trim().min(4).max(500),
    petName: z.string().trim().min(1).max(120),
    petType: z.enum(['Dog', 'Cat', 'Bird', 'Other']),
    petBreed: z.string().trim().max(120).optional().default(''),
    petAge: z.string().trim().max(40).optional().default(''),
    plotSector: z.enum(['Sector A', 'Sector B', 'Sector C']).optional(),
    plotRow: z.string().trim().max(32).optional(),
    plotSeat: z.string().trim().regex(/^\d{1,3}$/, 'Plot seat must be numeric').optional(),
    selectionType: z.enum(['COMBO', 'STANDALONE']),
    selectedComboPackageId: z.string().trim().min(1).max(64).optional(),
    selectedServiceIds: z.array(z.string().trim().min(1).max(64)).max(25).optional(),
    paymentMethod: z.enum(['QR_CODE', 'CASH', 'WHATSAPP_PAY_LINK', 'ONLINE_UPI']),
    paymentReference: z.string().trim().max(120).optional().default(''),
    paymentDate: z
      .string()
      .trim()
      .regex(isoDateRegex, 'Payment date must be in YYYY-MM-DD format')
      .optional(),
    paymentVerified: z.literal(true, {
      error: 'Payment details must be verified before issuing the official bill',
    }),
    cremationDisposition: z.string().trim().max(200).optional(),
    cremationWitness: z.boolean().optional(),
    notes: z.string().trim().max(600).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.paymentMethod !== 'CASH' && data.paymentReference.trim().length < 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Transaction Reference / UTR number (minimum 4 characters) is required to verify digital payments',
        path: ['paymentReference'],
      });
    }
    // [DISABLED FOR NOW: Physical plot structure is not used; manage Name Plates without Plot Map]
    /*
    if (data.serviceType === 'BURIAL') {
      if (!data.plotSector) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Plot sector is required for burial bookings',
          path: ['plotSector'],
        });
      }
      if (!data.plotRow) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Plot row is required for burial bookings',
          path: ['plotRow'],
        });
      }
      if (!data.plotSeat) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Plot seat is required for burial bookings',
          path: ['plotSeat'],
        });
      }
    }
    */

    if (data.selectionType === 'COMBO' && !data.selectedComboPackageId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A combo package must be selected',
        path: ['selectedComboPackageId'],
      });
    }

    if (
      data.selectionType === 'STANDALONE' &&
      (!data.selectedServiceIds || data.selectedServiceIds.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one standalone service must be selected',
        path: ['selectedServiceIds'],
      });
    }
  });

export const createAuditSchema = z
  .object({
    tagSerial: z.string().trim().min(3).max(64),
    plotSector: z.string().trim().min(1).max(64).default('Sector A'),
    plotNumber: z.string().trim().min(1).max(32).default('A1-01'),
    locationId: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export const inviteStaffSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(255),
    displayName: z.string().trim().min(1).max(160).optional(),
    role: z.enum(['ADMIN', 'MANAGER', 'OPERATOR']),
    assignedLocationId: z.string().trim().min(1).max(64).optional().or(z.literal('')),
  })
  .strict()
  .superRefine((data, ctx) => {
    if ((data.role === 'MANAGER' || data.role === 'OPERATOR') && !data.assignedLocationId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Assigned cemetery branch is required for Manager and Operator roles',
        path: ['assignedLocationId'],
      });
    }
  });

export const updateStaffSchema = z
  .object({
    displayName: z.string().trim().min(1).max(160).optional(),
    role: z.enum(['ADMIN', 'MANAGER', 'OPERATOR']),
    assignedLocationId: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .optional()
      .or(z.literal(''))
      .nullable(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if ((data.role === 'MANAGER' || data.role === 'OPERATOR') && !data.assignedLocationId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Assigned cemetery branch is required for Manager and Operator roles',
        path: ['assignedLocationId'],
      });
    }
  });

export const cancelBillSchema = z
  .object({
    reason: z.string().trim().min(3, 'Please provide a cancellation reason').max(300),
  })
  .strict();

export const renewSubscriptionSchema = z
  .object({
    durationMonths: z.coerce
      .number()
      .int('Duration must be a whole number of months')
      .min(1, 'Minimum renewal period is 1 month')
      .max(120, 'Maximum renewal period is 120 months (10 years)'),
    billedAmount: z.coerce
      .number()
      .int('Subscription amount must be a whole rupee amount')
      .min(1, 'Subscription amount must be at least ₹1')
      .max(10_000_000, 'Subscription amount exceeds allowed limit'),
    discountAmount: z.coerce
      .number()
      .int('Discount must be a whole rupee amount')
      .min(0, 'Discount cannot be negative')
      .max(10_000_000)
      .optional()
      .default(0),
    paymentMethod: z.enum(['QR_CODE', 'CASH', 'WHATSAPP_PAY_LINK', 'ONLINE_UPI']),
    paymentReference: z.string().trim().max(120).optional().default(''),
    paymentDate: z
      .string()
      .trim()
      .regex(isoDateRegex, 'Payment date must be in YYYY-MM-DD format'),
    paymentVerified: z.literal(true, {
      error: 'Payment receipt must be explicitly verified before issuing the renewal bill',
    }),
    notes: z.string().trim().max(400).optional().default(''),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.discountAmount >= data.billedAmount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Discount must be less than the subscription amount (net payable must be at least ₹1)',
        path: ['discountAmount'],
      });
    }

    if (data.paymentMethod !== 'CASH' && data.paymentReference.trim().length < 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Transaction Reference / UTR number (minimum 4 characters) is required to verify digital payments',
        path: ['paymentReference'],
      });
    }
  });
