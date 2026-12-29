import { z } from "zod";

/** Input validator for server functions whose error is the first problem in plain words. */
export function validate<T extends z.ZodTypeAny>(schema: T) {
  return (input: unknown): z.output<T> => {
    const result = schema.safeParse(input);
    if (!result.success) throw new Error(result.error.issues[0]?.message ?? "Invalid input.");
    return result.data;
  };
}

export const idSchema = z.object({ id: z.string().uuid("Record not found.") });

export const requiredText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be ${max} characters or fewer.`);

/** Trimmed text; empty becomes null. */
export const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .nullable()
    .transform((v) => v || null);

export const optionalEmail = (label: string) =>
  optionalText(label, 320).pipe(z.string().email(`${label} is not a valid address.`).nullable());

export const isoDate = (label: string) =>
  z
    .string()
    .refine(
      (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v).toJSON()?.slice(0, 10) === v,
      `${label} must be a valid date.`,
    );

export const money = (label: string) =>
  z
    .number()
    .min(0.01, `${label} must be greater than zero.`)
    .max(999_999_999_999.99, `${label} is too large.`);
