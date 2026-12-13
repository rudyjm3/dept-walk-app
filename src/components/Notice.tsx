export function Notice({ error }: { error?: string | string[] }) {
  return error ? <p role="alert" className="error">{String(error)}</p> : null;
}
