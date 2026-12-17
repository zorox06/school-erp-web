import React, { useState } from "react";
import { readable } from "./backend";
export const reason = (e) =>
  e?.code === "42501"
    ? "Access denied. Check your school ID, account and permissions."
    : e?.code === "23505"
      ? "This assignment already exists. Remove the existing homeroom assignment before replacing it."
      : e?.code === "P0001"
        ? e.message
        : readable(e);
export function Form({
  title,
  children,
  action,
  button,
  after,
  disabled = false,
  submitDisabled = false,
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    try {
      const result = await action(Object.fromEntries(new FormData(form)));
      form.reset();
      after?.(result);
    } catch (err) {
      setError(reason(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="school-form" onSubmit={submit}>
      {title && <h3>{title}</h3>}
      <fieldset disabled={busy || disabled}>
        {children}
        <button className="primary" disabled={submitDisabled}>
          {busy ? "Saving…" : button}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
export const Input = ({ label, name, ...props }) => (
  <label>
    {label}
    <input name={name} required {...props} />
  </label>
);
