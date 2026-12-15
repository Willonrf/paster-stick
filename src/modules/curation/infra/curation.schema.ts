import type { Framing } from "@/shared/framing";
import { EntitySchema } from "typeorm";
import { FORMATS, type StickerFormat } from "@/shared/sticker-format";
import { ARTWORK_STATUSES, type ArtworkStatus } from "../domain/artwork";
import type { Approval } from "../domain/review";

export interface ArtworkRow {
  id: string;
  artistId: string | null;
  title: string;
  description: string;
  format: StickerFormat;
  status: ArtworkStatus;
  submissions: number;
  submittedAt: Date | null;
  approval: Approval | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

export interface ArtworkSubmissionRow {
  id: string;
  artworkId: string;
  number: number;
  fileKey: string;
  fileKind: "PNG" | "PDF" | "SVG";
  fileSize: number;
  width: number | null;
  height: number | null;
  framing: Framing | null;
  printKey: string | null;
  showcaseKey: string | null;
  cutKey: string | null;
  derivedAt: Date | null;
  licenseVersion: string;
  authorshipDeclaredAt: Date;
  submittedAt: Date;
}

export interface ArtworkHistoryRow {
  id: string;
  artworkId: string;
  fromStatus: ArtworkStatus | null;
  toStatus: ArtworkStatus;
  actorId: string | null;
  comment: string | null;
  reason: string | null;
  at: Date;
}

const list = (values: readonly string[]) =>
  values.map((v) => `'${v}'`).join(", ");

export const ArtworkSchema = new EntitySchema<ArtworkRow>({
  name: "Artwork",
  tableName: "artworks",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    // Usuário artista do identity, só por id
    artistId: { type: "uuid", name: "artist_id", nullable: true },
    title: { type: "varchar", length: 80 },
    description: { type: "text", default: "" },
    format: { type: "text" },
    status: { type: "text", default: "RASCUNHO" },
    submissions: { type: "integer", default: 0 },
    submittedAt: { type: "timestamptz", name: "submitted_at", nullable: true },
    approval: { type: "jsonb", nullable: true },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
    version: { type: "integer", default: 1 },
  },
  checks: [
    {
      name: "CHK_artworks_status",
      expression: `"status" IN (${list(ARTWORK_STATUSES)})`,
    },
    {
      name: "CHK_artworks_format",
      expression: `"format" IN (${list(FORMATS)})`,
    },
  ],
  indices: [
    { name: "IDX_artworks_artist", columns: ["artistId", "createdAt"] },
    { name: "IDX_artworks_status", columns: ["status", "submittedAt"] },
  ],
});

/** Cada envio guarda o arquivo, a licença aceita e a declaração de autoria. */
export const ArtworkSubmissionSchema = new EntitySchema<ArtworkSubmissionRow>({
  name: "ArtworkSubmission",
  tableName: "artwork_submissions",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    artworkId: { type: "uuid", name: "artwork_id" },
    number: { type: "integer" },
    fileKey: { type: "text", name: "file_key", unique: true },
    fileKind: { type: "text", name: "file_kind" },
    fileSize: { type: "integer", name: "file_size" },
    width: { type: "integer", nullable: true },
    height: { type: "integer", nullable: true },
    framing: { type: "jsonb", nullable: true },
    printKey: { type: "text", name: "print_key", nullable: true },
    showcaseKey: { type: "text", name: "showcase_key", nullable: true },
    cutKey: { type: "text", name: "cut_key", nullable: true },
    derivedAt: { type: "timestamptz", name: "derived_at", nullable: true },
    licenseVersion: { type: "varchar", length: 20, name: "license_version" },
    authorshipDeclaredAt: {
      type: "timestamptz",
      name: "authorship_declared_at",
    },
    submittedAt: { type: "timestamptz", name: "submitted_at" },
  },
  relations: {
    artwork: {
      type: "many-to-one",
      target: "Artwork",
      joinColumn: { name: "artwork_id" },
      onDelete: "RESTRICT",
    },
  } as never,
  checks: [
    {
      name: "CHK_artwork_submissions_kind",
      expression: `"file_kind" IN ('PNG', 'PDF', 'SVG')`,
    },
  ],
  uniques: [
    {
      name: "UQ_artwork_submissions_number",
      columns: ["artworkId", "number"],
    },
  ],
});

export const ArtworkHistorySchema = new EntitySchema<ArtworkHistoryRow>({
  name: "ArtworkHistory",
  tableName: "artwork_status_history",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    artworkId: { type: "uuid", name: "artwork_id" },
    fromStatus: { type: "text", name: "from_status", nullable: true },
    toStatus: { type: "text", name: "to_status" },
    actorId: { type: "text", name: "actor_id", nullable: true },
    comment: { type: "text", nullable: true },
    reason: { type: "text", nullable: true },
    at: { type: "timestamptz" },
  },
  relations: {
    artwork: {
      type: "many-to-one",
      target: "Artwork",
      joinColumn: { name: "artwork_id" },
      onDelete: "RESTRICT",
    },
  } as never,
  indices: [
    {
      name: "IDX_artwork_status_history_artwork",
      columns: ["artworkId", "at"],
    },
  ],
});

export const curationSchemas = [
  ArtworkSchema,
  ArtworkSubmissionSchema,
  ArtworkHistorySchema,
];
