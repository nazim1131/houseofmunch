import { useId, useState, type ChangeEvent } from "react";
export function AuthError({ message, id }: { message: string | undefined; id?: string }) {
  return message ? (
    <span id={id} role="alert" className="font-body text-body-sm text-error">
      {message}
    </span>
  ) : null;
}
export const validPhone = (value: string) =>
  /^\+?[\d\s().-]+$/.test(value) &&
  value.replace(/\D/g, "").length >= 10 &&
  value.replace(/\D/g, "").length <= 15;
export const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export function useAuthForm(initial: Record<string, string>) {
  const id = useId();
  const errorId = (key: string) => `${id}-${key}-error`;
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const bind = (key: string, label?: string) => ({
    "aria-label": label,
    "aria-describedby": errors[key] ? errorId(key) : undefined,
    name: key,
    value: values[key] ?? "",
    "aria-invalid": Boolean(errors[key]),
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = event.target.value;
      setValues((previous) => ({ ...previous, [key]: value }));
      setErrors((previous) => ({ ...previous, [key]: "" }));
    },
  });
  return { values, setValues, errors, setErrors, bind, errorId };
}
