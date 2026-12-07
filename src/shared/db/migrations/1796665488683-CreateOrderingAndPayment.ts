import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreateOrderingAndPayment1796665488683 implements MigrationInterface {
  name = "CreateOrderingAndPayment1796665488683";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "orders" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" SERIAL NOT NULL, "customer_id" text NOT NULL, "customer_email" text NOT NULL, "customer_name" text NOT NULL, "status" text NOT NULL, "subtotal_cents" integer NOT NULL, "discount_cents" integer NOT NULL, "shipping_cents" integer NOT NULL, "total_cents" integer NOT NULL, "coupon_code" text, "shipping_service" text NOT NULL, "shipping_days" smallint NOT NULL, "shipping_address" jsonb NOT NULL, "payment_method" text NOT NULL, "payment_id" uuid, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "paid_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "version" integer NOT NULL DEFAULT '1', CONSTRAINT "UQ_4e174e347d448617acdf98fef0d" UNIQUE ("number"), CONSTRAINT "CHK_orders_status" CHECK ("status" IN ('CRIADO', 'AGUARDANDO_PAGAMENTO', 'PAGO', 'FATURADO', 'EM_PRODUCAO', 'PRONTO_PARA_ENVIO', 'ENVIADO', 'ENTREGUE', 'CANCELADO', 'EXPIRADO', 'REEMBOLSADO')), CONSTRAINT "CHK_orders_payment_method" CHECK ("payment_method" IN ('PIX', 'CARTAO')), CONSTRAINT "CHK_orders_totals" CHECK ("subtotal_cents" >= 0 AND "shipping_cents" >= 0 AND "discount_cents" BETWEEN 0 AND "subtotal_cents" AND "total_cents" = "subtotal_cents" - "discount_cents" + "shipping_cents"), CONSTRAINT "PK_710e2d4957aa5878dfe94e4ac2f" PRIMARY KEY ("id"))`,
    );
    // Números de pedido visíveis ao cliente começam em #1001
    await queryRunner.query(
      `ALTER SEQUENCE "orders_number_seq" RESTART WITH 1001`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_orders_customer" ON "orders"  ("customer_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_orders_awaiting_payment" ON "orders"  ("expires_at") WHERE "status" IN ('CRIADO', 'AGUARDANDO_PAGAMENTO')`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_orders_paid_at" ON "orders"  ("paid_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "order_items" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "position" smallint NOT NULL, "sku" text NOT NULL, "product_id" uuid NOT NULL, "product_name" text NOT NULL, "size" text NOT NULL, "material" text NOT NULL, "unit_price_cents" integer NOT NULL, "quantity" integer NOT NULL, "discount_cents" integer NOT NULL, "total_cents" integer NOT NULL, "artist_id" text, "commission_bps" integer, CONSTRAINT "CHK_order_items_values" CHECK ("quantity" >= 1 AND "unit_price_cents" >= 0 AND "discount_cents" >= 0 AND "total_cents" = "unit_price_cents" * "quantity" - "discount_cents"), CONSTRAINT "PK_005269d8574e6fac0493715c308" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_order_items_order" ON "order_items"  ("order_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "order_status_history" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "from_status" text, "to_status" text NOT NULL, "actor_id" text, "reason" text, "at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_e6c66d853f155531985fc4f6ec8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_order_status_history_order" ON "order_status_history"  ("order_id", "at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "payments" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "customer_id" text NOT NULL, "provider" text NOT NULL, "provider_payment_id" text NOT NULL, "method" text NOT NULL, "status" text NOT NULL, "status_detail" text, "amount_cents" integer NOT NULL, "installments" smallint, "pix_code" text, "expires_at" TIMESTAMP WITH TIME ZONE, "raw_payload" jsonb NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_payments_provider_payment" UNIQUE ("provider", "provider_payment_id"), CONSTRAINT "CHK_payments_status" CHECK ("status" IN ('PENDENTE', 'APROVADO', 'RECUSADO', 'CANCELADO', 'REEMBOLSADO', 'ESTORNADO')), CONSTRAINT "CHK_payments_method" CHECK ("method" IN ('PIX', 'CARTAO')), CONSTRAINT "CHK_payments_amount" CHECK ("amount_cents" > 0), CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_payments_order" ON "payments"  ("order_id", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD CONSTRAINT "FK_145532db85752b29c57d2b7b1f1" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_status_history" ADD CONSTRAINT "FK_1ca7d5228cf9dc589b60243933c" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_status_history" DROP CONSTRAINT "FK_1ca7d5228cf9dc589b60243933c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP CONSTRAINT "FK_145532db85752b29c57d2b7b1f1"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_payments_order"`);
    await queryRunner.query(`DROP TABLE "payments"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_order_status_history_order"`,
    );
    await queryRunner.query(`DROP TABLE "order_status_history"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_order_items_order"`);
    await queryRunner.query(`DROP TABLE "order_items"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_orders_paid_at"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_orders_awaiting_payment"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_orders_customer"`);
    await queryRunner.query(`DROP TABLE "orders"`);
  }
}
