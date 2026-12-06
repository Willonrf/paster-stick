import { EntitySchema } from "typeorm";

export interface NotificationRow {
  id: string;
  userId: string;
  eventId: string;
  channel: string;
  template: string;
  sentAt: Date;
}

export const NotificationSchema = new EntitySchema<NotificationRow>({
  name: "Notification",
  tableName: "notifications",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    userId: { type: "text", name: "user_id" },
    eventId: { type: "uuid", name: "event_id" },
    channel: { type: "text" },
    template: { type: "text" },
    sentAt: { type: "timestamptz", name: "sent_at", createDate: true },
  },
  uniques: [
    {
      name: "UQ_notifications_event_user_template",
      columns: ["eventId", "userId", "template"],
    },
  ],
  indices: [{ name: "IDX_notifications_user", columns: ["userId"] }],
});
