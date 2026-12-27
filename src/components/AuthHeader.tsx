/** Name and icon shown on the sign-in and PIN screens. */
export function AuthHeader() {
  return (
    <header className="flex flex-col items-center gap-3 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- the app's own icon, already the right file */}
      <img src="/icon.png" alt="" width={88} height={88} className="rounded-[22px]" />
      <h1 className="!text-[28px]">Department Walk</h1>
      <p className="muted">Walk it. Flag it. Fix it.</p>
    </header>
  );
}
