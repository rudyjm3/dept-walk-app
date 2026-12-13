import { signIn } from "@/app/actions";
import { Notice } from "@/components/Notice";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <main className="page">
      <h1>Aisle Walk</h1>
      <Notice error={error} />
      <form action={signIn} className="card">
        <label className="field">Email
          <input className="input" type="email" name="email" autoComplete="username" required />
        </label>
        <label className="field">Password
          <input className="input" type="password" name="password" autoComplete="current-password" required />
        </label>
        <button className="btn">Sign in</button>
      </form>
    </main>
  );
}
