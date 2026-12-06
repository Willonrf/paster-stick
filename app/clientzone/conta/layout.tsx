import { AreaHeader } from "../../_components/area-header";
import { guardArea } from "../../_lib/guard";

export default async function AccountLayout({
  children,
}: LayoutProps<"/clientzone/conta">) {
  const user = await guardArea("conta", "/clientzone/conta");
  return (
    <>
      <AreaHeader user={user} area="clientzone" />
      <main className="area-main">{children}</main>
    </>
  );
}
