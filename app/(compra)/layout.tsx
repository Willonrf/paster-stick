import Link from "next/link";
import { StoreFooter } from "../_components/store-footer";

/** Checkout: cabeçalho reduzido, sem navegação, para o cliente não sair do funil. */
export default function PurchaseLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="area-header area-loja">
        <div className="area-header-inner checkout-header">
          <Link href="/" className="logo">
            Paster Stick
          </Link>
          <p className="checkout-secure">Compra segura</p>
          <Link href="/carrinho" className="checkout-back">
            Voltar ao carrinho
          </Link>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1} className="area-main">
        {children}
      </main>
      <StoreFooter />
    </>
  );
}
