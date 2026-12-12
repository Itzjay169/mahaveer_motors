import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email required").max(160),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(100),
  email: z.string().trim().email("Valid email required").max(160),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{8,16}$/, "Valid 10-digit phone number required"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
  consentDpdp: z.boolean().refine((v) => v === true, {
    message: "DPDP data processing consent is required to register.",
  }),
  consentAnalytics: z.boolean().optional().default(false),
});

export const carUpsertSchema = z.object({
  brand: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(80),
  variant: z.string().trim().max(80).default(""),
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  manufacturingYear: z.coerce.number().int().min(1995).max(2027),
  engineCc: z.coerce.number().int().min(0).max(10000).default(1197),
  cylinders: z.coerce.number().int().min(0).max(16).default(4),
  power: z.string().trim().max(60).default(""),
  torque: z.string().trim().max(60).default(""),
  fuelType: z.enum(["Petrol", "Diesel", "CNG", "Electric", "Hybrid"]),
  mileage: z.string().trim().max(40).default(""),
  transmission: z.enum(["Manual", "Automatic", "AMT", "CVT", "DCT"]),
  kmDriven: z.coerce.number().int().min(0).max(999999),
  ownership: z.enum(["1st Owner", "2nd Owner", "3rd Owner", "4th+ Owner"]),
  exteriorColor: z.string().trim().min(1).max(50),
  interiorColor: z.string().trim().max(50).default("Black & Beige"),
  bodyType: z.string().trim().min(1).max(40).default("SUV"),
  doors: z.coerce.number().int().min(2).max(6).default(5),
  seatingCapacity: z.coerce.number().int().min(2).max(12).default(5),
  registrationNumber: z.string().trim().max(30).default(""),
  insuranceStatus: z.string().trim().max(60).default("Comprehensive Valid"),
  rcStatus: z.string().trim().max(60).default("Original RC Ready"),
  carCondition: z.string().trim().max(60).default("Certified Excellent"),
  serviceHistory: z.string().trim().max(120).default("Authorized Service History"),
  fixedPrice: z.coerce.number().int().min(10000).max(100000000),
  discountedPrice: z.coerce.number().int().min(0).max(100000000).nullable().optional(),
  descriptionHtml: z.string().max(12000).default(""),
  features: z.array(z.string().trim().max(60)).max(50).default([]),
  images: z.array(z.string().trim().max(300)).max(15).default([]),
  status: z.enum(["published", "draft", "sold", "unpublished"]).default("published"),
  isFeatured: z.boolean().default(false),
  vendorId: z.coerce.number().int().positive().nullable().optional(),
});

export const enquirySchema = z.object({
  carId: z.coerce.number().int().positive().nullable().optional(),
  customerName: z.string().trim().min(2, "Name is required").max(100),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{8,16}$/, "Valid phone number is required"),
  email: z.string().trim().email().max(160).or(z.literal("")).default(""),
  message: z.string().trim().max(1500).default(""),
  enquiryType: z
    .enum(["buy", "sell_valuation", "refinance", "car_spa", "whatsapp"])
    .default("buy"),
});

export const bookingSchema = z.object({
  carId: z.coerce.number().int().positive().nullable().optional(),
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{8,16}$/, "Valid phone required"),
  customerEmail: z.string().trim().email().max(160).or(z.literal("")).default(""),
  bookingType: z
    .enum(["test_drive", "token_reservation", "car_spa", "refinance"])
    .default("test_drive"),
  scheduledDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Please choose a valid date")
    .refine((value) => {
      const parsed = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    }, "Please choose a valid date"),
  tokenAmount: z.coerce.number().int().min(0).max(500000).default(0),
});

export const ticketSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{8,16}$/, "Valid phone required"),
  customerEmail: z.string().trim().email().max(160).or(z.literal("")).default(""),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(3).max(2000),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
});

export const reviewSchema = z.object({
  carId: z.coerce.number().int().positive().nullable().optional(),
  authorName: z.string().trim().min(2).max(80),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(4).max(1000),
});
