import { guardArea } from "../../_lib/guard";

// O cabeçalho vem do layout da loja, app/(loja); aqui só a exigência de sessão.
export default async function AccountLayout({
  children,
}: LayoutProps<"/conta">) {
  await guardArea("conta", "/conta");
  return children;
}
