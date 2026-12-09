import { headers } from "next/headers";
import Link from "next/link";
import { countCartItems } from "@/modules/cart";
import { getCurrentUser } from "@/modules/identity";
import { BagIcon } from "../_components/icons";
import { StoreFooter } from "../_components/store-footer";
import { StoreHeader } from "../_components/store-header";
import { cartOwner } from "../_lib/cart";

export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser(await headers());
  const cartCount = await countCartItems(await cartOwner(user));
  return (
    <>
      <StoreHeader
        user={user}
        cartDrawer={
          <Link
            href="/carrinho"
            className="icon-button cart-button"
            aria-label={cartCount ? `Carrinho, ${cartCount} itens` : "Carrinho"}
          >
            <BagIcon />
            {cartCount > 0 && (
              <span className="cart-badge" aria-hidden="true">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}
          </Link>
        }
      />
      <main className="area-main">{children}</main>
      <StoreFooter />
    </>
  );
}
