import type { EntityManager } from "typeorm";
import { describe, expect, it } from "vitest";
import type { CurrentUser } from "@/modules/identity";
import type { Shipment } from "../domain/shipment";
import { makeExpedition } from "./expedition";
import type {
  RemoteLabelStatus,
  ShipmentRepository,
  ShippingLabeler,
  ShippingOrder,
} from "./ports";

const ORDER_ID = "00000000-0000-4000-8000-000000000001";
const admin: CurrentUser = {
  id: "adm",
  email: "a@b.c",
  name: "A",
  roles: ["ADMIN"],
  twoFactorEnabled: true,
};
const sender = {
  name: "Paster Stick",
  companyDocument: "11222333000181",
  stateRegister: null,
  phone: "11912345678",
  email: "envios@exemplo.com",
  street: "Av. Paulista",
  number: "1000",
  complement: null,
  district: "Bela Vista",
  city: "São Paulo",
  state: "SP",
};
const order: ShippingOrder = {
  id: ORDER_ID,
  number: 1001,
  status: "PRONTO_PARA_ENVIO",
  customerId: "c",
  customerEmail: "c@exemplo.com",
  customerName: "Ana",
  shippingService: "PAC",
  address: {
    recipient: "Ana",
    postalCode: "20040002",
    street: "Rua A",
    number: "1",
    complement: null,
    district: "Centro",
    city: "Rio",
    state: "RJ",
  },
  items: [{ productName: "Gato", quantity: 3, totalCents: 3000 }],
  invoice: { key: "3".repeat(44) },
};

/** Envio em memória e transportadora que pode falhar num passo. */
function setup(
  opts: { failOn?: keyof ShippingLabeler; claimed?: boolean } = {},
) {
  let row: (Shipment & { locked: boolean }) | null = null;
  const remote = new Map<string, RemoteLabelStatus>();
  const calls: string[] = [];
  let failOn = opts.failOn;
  const step = (name: keyof ShippingLabeler) => {
    calls.push(name);
    if (failOn === name) {
      failOn = undefined;
      throw new Error(`falha em ${name}`);
    }
  };
  const labeler: ShippingLabeler = {
    provider: "melhor_envio",
    async addToCart() {
      step("addToCart");
      remote.set("me-1", "no_carrinho");
      return { providerShipmentId: "me-1", priceCents: 1500 };
    },
    async status(id) {
      return { status: remote.get(id)!, trackingCode: null };
    },
    async checkout(id) {
      step("checkout");
      remote.set(id, "paga");
    },
    async generate(id) {
      step("generate");
      remote.set(id, "gerada");
    },
    async print() {
      step("print");
      return "https://me/print";
    },
  };
  const shipments: ShipmentRepository = {
    findByOrder: async () => (row ? { ...row } : null),
    async ensure(_, s) {
      row ??= {
        ...s,
        id: "s1",
        providerShipmentId: null,
        status: "NO_CARRINHO",
        priceCents: null,
        labelUrl: null,
        trackingCode: null,
        shippedAt: null,
        createdAt: new Date(),
        locked: opts.claimed ?? false,
      };
    },
    async claim() {
      if (row!.locked) return false;
      row!.locked = true;
      return true;
    },
    async release() {
      row!.locked = false;
    },
    async update(_, __, patch) {
      Object.assign(row!, patch);
    },
    // Mesma condição do UPDATE do repositório
    async ship(_, __, shipped) {
      const r = row!;
      const allowed =
        r.status !== "ENVIADA" &&
        !r.locked &&
        (r.status === "ETIQUETA_GERADA" || r.providerShipmentId === null);
      if (!allowed) return false;
      if (r.providerShipmentId === null) r.provider = "manual";
      Object.assign(r, { status: "ENVIADA", ...shipped });
      return true;
    },
  };
  const manager = {} as EntityManager;
  const expedition = makeExpedition({
    orders: { find: async () => order },
    labeler,
    shipments,
    senders: { get: async () => sender, save: async () => {} },
    settings: {
      get: async () => ({
        originPostalCode: "01310100",
        freeShippingMinCents: null,
      }),
      save: async () => {},
    },
    events: { publish: async () => {} },
    recordAuditLog: async () => {},
    read: async () => manager,
    write: (run) => run(manager),
  });
  const buy = () =>
    expedition.buyLabel(admin, {
      orderId: ORDER_ID,
      recipientDocument: "52998224725",
      recipientPhone: "",
    });
  return { buy, calls, remote, row: () => row, expedition };
}

describe("buyLabel", () => {
  it.each(["checkout", "generate", "print"] as const)(
    "falha em %s: a nova tentativa continua sem pagar de novo",
    async (failOn) => {
      const t = setup({ failOn });
      await expect(t.buy()).rejects.toThrow(`falha em ${failOn}`);
      expect(t.row()!.locked).toBe(false);
      const label = await t.buy();
      expect(label).toMatchObject({
        status: "ETIQUETA_GERADA",
        labelUrl: "https://me/print",
        priceCents: 1500,
      });
      expect(t.calls.filter((c) => c === "addToCart")).toHaveLength(1);
      // Só repete o pagamento que não aconteceu
      expect(t.calls.filter((c) => c === "checkout")).toHaveLength(
        failOn === "checkout" ? 2 : 1,
      );
    },
  );

  it("carrinho vencido no Melhor Envio: limpa e pede nova compra", async () => {
    const t = setup({ failOn: "checkout" });
    await expect(t.buy()).rejects.toThrow();
    t.remote.set("me-1", "cancelada");
    await expect(t.buy()).rejects.toThrow("foi cancelada");
    expect(t.row()).toMatchObject({
      providerShipmentId: null,
      status: "NO_CARRINHO",
    });
    expect(await t.buy()).toMatchObject({ status: "ETIQUETA_GERADA" });
    expect(t.calls.filter((c) => c === "addToCart")).toHaveLength(2);
  });

  it("outra compra em andamento é recusada", async () => {
    const t = setup({ claimed: true });
    await expect(t.buy()).rejects.toThrow("Outra pessoa está comprando");
    expect(t.calls).toEqual([]);
  });

  it("envio manual não compra etiqueta; envio sem etiqueta pronta é recusado", async () => {
    const t = setup({ failOn: "checkout" });
    await expect(t.buy()).rejects.toThrow();
    await expect(
      t.expedition.markShipped(admin, {
        orderId: ORDER_ID,
        trackingCode: "AB123456789BR",
      }),
    ).rejects.toThrow("compra da etiqueta não terminou");
    t.row()!.provider = "manual";
    await expect(t.buy()).rejects.toThrow("etiqueta própria");
  });

  it("carrinho recusado não trava: segue com etiqueta comprada fora", async () => {
    const t = setup({ failOn: "addToCart" });
    await expect(t.buy()).rejects.toThrow("falha em addToCart");
    expect(t.row()).toMatchObject({ providerShipmentId: null, locked: false });
    await expect(
      t.expedition.markShipped(admin, {
        orderId: ORDER_ID,
        trackingCode: "AB123456789BR",
      }),
    ).resolves.toBe("AB123456789BR");
    expect(t.row()).toMatchObject({
      provider: "manual",
      status: "ENVIADA",
      trackingCode: "AB123456789BR",
    });
  });

  it("rastreio ainda não informado pela transportadora", async () => {
    const t = setup();
    await t.buy();
    await expect(
      t.expedition.markShipped(admin, { orderId: ORDER_ID, trackingCode: "" }),
    ).rejects.toThrow("ainda não informou o rastreio");
  });
});
