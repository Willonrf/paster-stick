import type { NotificationLog } from "../application/ports";
import { NotificationSchema } from "./notification.schema";

export const typeormNotificationLog: NotificationLog = {
  async register(manager, record) {
    const result = await manager
      .createQueryBuilder()
      .insert()
      .into(NotificationSchema)
      .values(record)
      .orIgnore()
      .execute();
    return result.raw.length > 0;
  },
};
