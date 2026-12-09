import type { EventHandler } from "@/shared/events";

/** Payload de `usuario.anonimizado` v1 (publicado pelo módulo identity). */
interface UsuarioAnonimizadoV1 {
  userId: string;
}

/** LGPD: a conta foi excluída e o carrinho dela não precisa ficar. */
export function makeCartHandlers(deps: {
  deleteCustomerCarts: (
    manager: Parameters<EventHandler["handle"]>[1],
    customerId: string,
  ) => Promise<void>;
}): EventHandler<UsuarioAnonimizadoV1>[] {
  return [
    {
      name: "cart.apaga_carrinho_do_cliente",
      eventType: "usuario.anonimizado",
      async handle(event, manager) {
        if (event.version !== 1) {
          throw new Error(`${event.type} v${event.version} não suportado`);
        }
        await deps.deleteCustomerCarts(manager, event.payload.userId);
      },
    },
  ];
}
