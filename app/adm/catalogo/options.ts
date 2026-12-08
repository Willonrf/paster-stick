import "server-only";
import {
  FORMATS,
  FORMAT_LABELS,
  MATERIALS,
  MATERIAL_LABELS,
  SIZES,
  SIZE_LABELS,
} from "@/modules/catalog";

/** Opções da grade de variantes, a partir do domínio (fonte única). */
export const variantOptions = {
  formats: FORMATS.map((value) => ({ value, label: FORMAT_LABELS[value] })),
  sizes: SIZES.map((value) => ({ value, label: SIZE_LABELS[value] })),
  materials: MATERIALS.map((value) => ({
    value,
    label: MATERIAL_LABELS[value],
  })),
};
