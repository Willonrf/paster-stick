import { headers } from "next/headers";
import { countCartItems } from "@/modules/cart";
import { getCurrentUser } from "@/modules/identity";
import { CartDrawer } from "../_components/cart-drawer";
import { StoreFooter } from "../_components/store-footer";
import { StoreHeader } from "../_components/store-header";
import { cartOwner } from "../_lib/cart";

export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser(await headers());
  const cartCount = await countCartItems(await cartOwner(user));
  return (
    <>
      <StoreHeader user={user} cartDrawer={<CartDrawer count={cartCount} />} />
      <main id="conteudo" tabIndex={-1} className="area-main">
        {children}
      </main>
      <StoreFooter />
    </>
  );
}
