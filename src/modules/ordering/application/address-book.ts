import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import { OrderError } from "../domain/errors";
import type { ShippingAddress } from "../domain/order";
import {
  assertCanSaveAnother,
  sortSavedAddresses,
  type SavedAddress,
} from "../domain/saved-address";

export interface SavedAddressRepository {
  list(manager: EntityManager, customerId: string): Promise<SavedAddress[]>;
  /** Trava os endereços do cliente até o fim da transação (limite de 5). */
  lock(manager: EntityManager, customerId: string): Promise<void>;
  insert(
    manager: EntityManager,
    customerId: string,
    input: { label: string | null; address: ShippingAddress },
  ): Promise<string>;
  /** false se o endereço não existe ou é de outro cliente. */
  update(
    manager: EntityManager,
    customerId: string,
    id: string,
    input: { label: string | null; address: ShippingAddress },
  ): Promise<boolean>;
  remove(
    manager: EntityManager,
    customerId: string,
    id: string,
  ): Promise<boolean>;
  /** Marca só `id` como padrão; false se não é do cliente. */
  setDefault(
    manager: EntityManager,
    customerId: string,
    id: string,
  ): Promise<boolean>;
}

export interface AddressInput {
  label: string | null;
  address: ShippingAddress;
  makeDefault: boolean;
}

const NOT_FOUND = "Endereço não encontrado.";

/**
 * Endereços guardados na conta (L2). Toda operação filtra pelo dono: o id de
 * outra pessoa é tratado como inexistente. O primeiro vira o padrão; apagar
 * o padrão promove o mais novo.
 */
export function makeAddressBook(deps: {
  repository: SavedAddressRepository;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
}) {
  const { repository } = deps;

  async function promoteNewest(manager: EntityManager, customerId: string) {
    const [newest] = sortSavedAddresses(
      await repository.list(manager, customerId),
    );
    if (newest && !newest.isDefault) {
      await repository.setDefault(manager, customerId, newest.id);
    }
  }

  return {
    async list(user: CurrentUser) {
      authorize(user, "conta");
      return sortSavedAddresses(
        await repository.list(await deps.read(), user.id),
      );
    },

    /** Guarda um endereço novo; devolve o id. */
    async add(user: CurrentUser, input: AddressInput) {
      authorize(user, "conta");
      return deps.write(async (manager) => {
        await repository.lock(manager, user.id);
        const current = await repository.list(manager, user.id);
        assertCanSaveAnother(current.length);
        const id = await repository.insert(manager, user.id, input);
        if (input.makeDefault || current.length === 0) {
          await repository.setDefault(manager, user.id, id);
        }
        return id;
      });
    },

    async update(user: CurrentUser, id: string, input: AddressInput) {
      authorize(user, "conta");
      await deps.write(async (manager) => {
        if (!(await repository.update(manager, user.id, id, input))) {
          throw new OrderError(NOT_FOUND);
        }
        if (input.makeDefault) {
          await repository.setDefault(manager, user.id, id);
        }
      });
    },

    async remove(user: CurrentUser, id: string) {
      authorize(user, "conta");
      await deps.write(async (manager) => {
        await repository.lock(manager, user.id);
        if (!(await repository.remove(manager, user.id, id))) {
          throw new OrderError(NOT_FOUND);
        }
        await promoteNewest(manager, user.id);
      });
    },

    async makeDefault(user: CurrentUser, id: string) {
      authorize(user, "conta");
      await deps.write(async (manager) => {
        if (!(await repository.setDefault(manager, user.id, id))) {
          throw new OrderError(NOT_FOUND);
        }
      });
    },
  };
}
