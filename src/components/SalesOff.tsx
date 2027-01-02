import { Link } from "./Link";

/** Shown in place of the sales review for a department that does not use it. */
export function SalesOff() {
  return (
    <section className="card">
      <p>Sales numbers are turned off for this department. Anything saved earlier is kept.</p>
      <Link href="/setup/sales" className="btn-light">Change setting</Link>
    </section>
  );
}
