import { EntitySchema } from "typeorm";

export interface CartRow {
  id: string;
  customerId: string | null;
  couponCode: string | null;
  postalCode: string | null;
  shippingService: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CartItemRow {
  cartId: string;
  sku: string;
  quantity: number;
  position: number;
}

export const CartSchema = new EntitySchema<CartRow>({
  name: "Cart",
  tableName: "carts",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    // Um carrinho por conta; anônimo quando null (id no cookie)
    customerId: {
      type: "text",
      name: "customer_id",
      nullable: true,
      unique: true,
    },
    couponCode: { type: "text", name: "coupon_code", nullable: true },
    postalCode: { type: "text", name: "postal_code", nullable: true },
    shippingService: { type: "text", name: "shipping_service", nullable: true },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
  },
  indices: [{ name: "IDX_carts_updated_at", columns: ["updatedAt"] }],
});

export const CartItemSchema = new EntitySchema<CartItemRow>({
  name: "CartItem",
  tableName: "cart_items",
  columns: {
    cartId: { type: "uuid", name: "cart_id", primary: true },
    // Referência ao catálogo só pelo SKU (estável); preço vem sempre do catálogo
    sku: { type: "text", primary: true },
    quantity: { type: "integer" },
    position: { type: "smallint" },
  },
  relations: {
    cart: {
      type: "many-to-one",
      target: "Cart",
      joinColumn: { name: "cart_id" },
      onDelete: "CASCADE",
    },
  } as never,
  checks: [
    {
      name: "CHK_cart_items_quantity",
      expression: `"quantity" BETWEEN 1 AND 999`,
    },
  ],
});

export const cartSchemas = [CartSchema, CartItemSchema];
