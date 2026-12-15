import { z } from "zod";

/** Recorte do editor, na imagem já girada (pixels do PNG ou viewBox do SVG). */
export const framingSchema = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().positive(),
    height: z.number().finite().positive(),
    outlineMm: z.number().finite().optional(),
    rotation: z.union([
      z.literal(0),
      z.literal(90),
      z.literal(180),
      z.literal(270),
    ]),
  })
  .nullable()
  .optional();
