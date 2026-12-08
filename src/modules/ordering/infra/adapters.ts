import { clearCart, getCart } from "@/modules/cart";
import { hasPrintingStarted } from "@/modules/production";
import type { CartPort, PrintingPort } from "../application/ports";

// Funções embrulhadas: os módulos se carregam em ciclo pelo registro de entidades.
export const cartAdapter: CartPort = {
  view: (owner) => getCart(owner),
  clear: (owner) => clearCart(owner),
};

export const printingAdapter: PrintingPort = {
  hasStarted: (orderId) => hasPrintingStarted(orderId),
};
