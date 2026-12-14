"use client";

import { useState } from "react";

/** Hands the PDF to the phone's share sheet, where the browser allows that. */
export function SharePdf({ url, name }: { url: string; name: string }) {
  const [state, setState] = useState<"" | "busy" | "failed">("");

  const share = async () => {
    setState("busy");
    try {
      const response = await fetch(url);
      if (!response.ok || !response.headers.get("content-type")?.includes("pdf")) throw new Error();
      const file = new File([await response.blob()], `${name}.pdf`, { type: "application/pdf" });
      if (!navigator.canShare?.({ files: [file] })) throw new Error();
      await navigator.share({ files: [file], title: name });
      setState("");
    } catch (error) {
      // Closing the share sheet is not a failure.
      setState((error as Error).name === "AbortError" ? "" : "failed");
    }
  };

  return (
    <>
      <button type="button" className="btn" onClick={share} disabled={state === "busy"}>
        {state === "busy" ? "Preparing…" : "Share PDF"}
      </button>
      {state === "failed" && <p role="alert" className="error">Sharing did not work here. Use Download PDF, then share the file.</p>}
    </>
  );
}
