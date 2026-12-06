import "server-only";
import {
  MATERIALS,
  MATERIAL_LABELS,
  SIZES,
  SIZE_LABELS,
} from "@/modules/catalog";

/** Opções da grade de variantes, a partir do domínio (fonte única). */
export const variantOptions = {
  sizes: SIZES.map((value) => ({ value, label: SIZE_LABELS[value] })),
  materials: MATERIALS.map((value) => ({
    value,
    label: MATERIAL_LABELS[value],
  })),
};
