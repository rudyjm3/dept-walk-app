import { headers } from "next/headers";
import QRCode from "qrcode";
import { Back } from "@/components/Back";
import { PrintButton } from "@/components/associate/PrintButton";
import { pageUser } from "@/lib/supabase/server";

/** A sheet to print and post: scan it to reach the sign-in page. */
export default async function QrSign() {
  await pageUser();
  const head = await headers();
  const host = head.get("x-forwarded-host") ?? head.get("host") ?? "";
  const url = `${/^(localhost|127\.)/.test(host) ? "http" : "https"}://${host}/login`;
  // Drawn here from our own address, so the markup is ours.
  const code = await QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return (
    <main className="page">
      <header className="band print:hidden">
        <Back href="/setup/associates" label="Associates" />
        <h1>Sign-in QR sign</h1>
      </header>
      <section className="card items-center text-center print:!pt-10">
        <h2 className="!text-[40px]">Department Walk</h2>
        <p className="text-xl">Walk it. Flag it. Fix it.</p>
        <p className="mt-3 text-2xl font-bold">Scan to sign in</p>
        <div className="w-full max-w-[320px]" role="img" aria-label={`QR code for ${url}`} dangerouslySetInnerHTML={{ __html: code }} />
        <p className="text-lg">Use your First Phone or your own phone.</p>
        <p className="text-lg">Sign in with your LDAP and 4-digit PIN.</p>
        <p className="muted break-all">{url.replace(/^https?:\/\//, "")}</p>
      </section>
      <PrintButton />
    </main>
  );
}
