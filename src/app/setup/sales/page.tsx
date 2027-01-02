import { Back } from "@/components/Back";
import { Notice } from "@/components/Notice";
import { SwitchButton } from "@/components/Switch";
import { getDepartments } from "@/lib/department";
import { pageUser } from "@/lib/supabase/server";
import { setSales } from "../actions";

export default async function SalesSetting({ searchParams }: PageProps<"/setup/sales">) {
  const supabase = await pageUser();
  const { list } = await getDepartments(supabase);
  const { error } = await searchParams;
  return (
    <main className="page">
      <header className="band">
        <Back />
        <h1>Sales numbers</h1>
      </header>
      <Notice error={error} />
      <p className="muted">Turn off to hide top and bottom and the sales review for a department, for you and its associates. Saved figures are kept.</p>
      {list.length === 0 && <p className="card muted">Add your departments first.</p>}
      {list.map((d) => (
        <form key={d.id} action={setSales} className="card">
          <input type="hidden" name="id" value={d.id} />
          <input type="hidden" name="on" value={d.sales_on ? "" : "1"} />
          <SwitchButton on={d.sales_on} label={`${d.number} ${d.name}`} />
        </form>
      ))}
    </main>
  );
}
