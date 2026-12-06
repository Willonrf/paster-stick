/**
 * Pacote de envio para N adesivos: envelope rígido de 20 × 16 cm (cabe o
 * maior adesivo, 12 cm, com proteção). Altura e peso crescem com a quantidade.
 * Medidas em cm e peso em kg, como pede a cotação.
 */
export interface Parcel {
  widthCm: number;
  lengthCm: number;
  heightCm: number;
  weightKg: number;
}

export const ENVELOPE_GRAMS = 40;
export const STICKER_GRAMS = 3;
export const STICKERS_PER_CM = 100;

export function parcelFor(quantity: number): Parcel {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new RangeError("Quantidade de adesivos inválida");
  }
  const grams = ENVELOPE_GRAMS + STICKER_GRAMS * quantity;
  return {
    widthCm: 16,
    lengthCm: 20,
    heightCm: 2 + Math.floor(quantity / STICKERS_PER_CM),
    weightKg: grams / 1000,
  };
}
