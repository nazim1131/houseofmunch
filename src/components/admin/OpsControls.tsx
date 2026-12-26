import { useId, type ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { shouldUseBackendApi } from "@/services/api";

/** Accessible focus-trapped, escape-dismissable modal dialog. */
export function OpsDialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="bg-light-surface-lowest text-light-on-surface rounded-xl border border-light-outline-variant p-gutter-lg max-h-[90vh] overflow-y-auto">
        <DialogTitle className="font-headline text-headline-md">{title}</DialogTitle>
        <DialogDescription className="font-body text-body-sm text-light-on-surface-variant">
          {shouldUseBackendApi()
            ? "Live workspace — changes sync with the House of Munch backend."
            : "Demo workspace — changes apply only to this page session."}
        </DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export function OpsButton({
  children,
  onClick,
  type = "button",
  disabled = false,
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="min-h-11 px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm disabled:opacity-50"
    >
      {children}
    </button>
  );
}
export function OpsError({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="font-body text-body-sm text-error">
      {message}
    </p>
  ) : null;
}
export function OpsField({
  label,
  value,
  onChange,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex flex-col gap-gutter-xs font-label text-label-sm">
      {label}
      <input
        id={id}
        type={type}
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full min-w-0 rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
      />
    </label>
  );
}
