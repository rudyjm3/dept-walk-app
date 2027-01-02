import type { Metadata } from "next";
import { AssociateNav } from "@/components/associate/AssociateNav";
import { IdleGuard } from "@/components/associate/IdleGuard";
import { mySales } from "@/lib/associate/sales";
import { ownDevice } from "@/lib/associate/session";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function My({ children }: LayoutProps<"/my">) {
  const [own, sales] = await Promise.all([ownDevice(), mySales()]);
  return (
    <div className="flex min-h-dvh flex-col">
      {!own && <IdleGuard />}
      {children}
      <AssociateNav sales={sales.tab} />
    </div>
  );
}
