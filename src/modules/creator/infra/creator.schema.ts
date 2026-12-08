import { EntitySchema } from "typeorm";
import type { StoredArtist } from "../application/ports";

export type ArtistProfileRow = StoredArtist & {
  createdAt: Date;
  updatedAt: Date;
};

export const ArtistProfileSchema = new EntitySchema<ArtistProfileRow>({
  name: "ArtistProfile",
  tableName: "artist_profiles",
  columns: {
    id: { type: "uuid", primary: true },
    // Conta do identity, só por id (sem FK entre módulos)
    userId: { type: "uuid", name: "user_id", unique: true },
    slug: { type: "varchar", length: 80, unique: true },
    displayName: { type: "varchar", length: 60, name: "display_name" },
    bio: { type: "text", nullable: true },
    avatarUrl: {
      type: "varchar",
      length: 300,
      name: "avatar_url",
      nullable: true,
    },
    socialLinks: { type: "jsonb", name: "social_links", default: () => "'{}'" },
    commissionBps: { type: "integer", name: "commission_bps", default: 2000 },
    documentKind: { type: "varchar", length: 4, name: "document_kind" },
    // AES-256-GCM com DATA_ENCRYPTION_KEY (src/shared/crypto.ts)
    documentEnc: { type: "text", name: "document_enc" },
    pixKeyType: { type: "varchar", length: 10, name: "pix_key_type" },
    pixKeyEnc: { type: "text", name: "pix_key_enc" },
    termsVersion: { type: "varchar", length: 20, name: "terms_version" },
    termsAcceptedAt: { type: "timestamptz", name: "terms_accepted_at" },
    status: { type: "varchar", length: 10, default: "ATIVO" },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
  },
  checks: [
    {
      name: "CHK_artist_profiles_status",
      expression: `"status" IN ('ATIVO', 'SUSPENSO')`,
    },
    {
      name: "CHK_artist_profiles_document_kind",
      expression: `"document_kind" IN ('CPF', 'CNPJ')`,
    },
    {
      name: "CHK_artist_profiles_commission",
      expression: `"commission_bps" BETWEEN 0 AND 10000`,
    },
  ],
});

export const creatorSchemas = [ArtistProfileSchema];
