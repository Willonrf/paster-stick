import { clearCart, getCart } from "@/modules/cart";
import type { CartPort } from "../application/ports";

// Funções embrulhadas: os módulos se carregam em ciclo pelo registro de entidades.
export const cartAdapter: CartPort = {
  view: (owner) => getCart(owner),
  clear: (owner) => clearCart(owner),
};
