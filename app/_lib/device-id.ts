import { z } from "zod";

/** Device ID do security.js ("armor.…"); qualquer outra coisa é descartada. */
const deviceIdInput = z.string().regex(/^[\w.:-]{1,512}$/);

export function parseDeviceId(value: unknown): string | null {
  const parsed = deviceIdInput.safeParse(value);
  return parsed.success ? parsed.data : null;
}
