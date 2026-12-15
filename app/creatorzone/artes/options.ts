import "server-only";
import { FORMATS, FORMAT_LABELS } from "@/shared/sticker-format";
import { formatHint } from "../../_lib/format-hints";
import type { FormatOption } from "./artwork-form";

export { formatHint };

export const formatOptions: FormatOption[] = FORMATS.map((value) => ({
  value,
  label: FORMAT_LABELS[value],
  hint: formatHint(value),
}));
