import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { siteContentService } from "@/services/site-content-service";
import { toast } from "sonner";
import { AuthError, useAuthForm } from "@/components/storefront/AuthForm";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { Icon } from "@/components/common/Icon";
import { BrandLogo } from "@/components/common/BrandLogo";
import {
  ContactBannerAccentWave,
  ContactBannerRightBurst,
  ContactBrushUnderline,
  ContactFormCornerWave,
  ContactHeadingAccent,
  ContactPageBottomWave,
  ContactTopFoodDoodles,
} from "@/components/storefront/ContactDecorations";
import { formatKitchenAddress, isStoreOpenNow } from "@/lib/store-hours";
import { createIdempotencyKey, isApiConfigured, shouldUseBackendApi } from "@/services/api";
import { contactService, validIndianMobile } from "@/services/contact-service";
import { publicSettingsService, usePublicSettings } from "@/services/public-settings-service";
import { storefrontAccountService } from "@/services/storefront-account-service";

const MAX_MESSAGE_LENGTH = 500;

export const Route = createFileRoute("/contact")({
  head: () => siteContentService.head("contact"),
  component: Page,
});

function Page() {
  const apiMode = shouldUseBackendApi();
  const publicSettingsState = usePublicSettings();
  const publicStatus = publicSettingsState.status;
  const fallbackContact = storefrontAccountService.getContact();
  const form = useAuthForm({ name: "", phone: "", orderId: "", message: "" });
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "warning" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (apiMode) {
      void publicSettingsService.getStatus({ force: true }).catch(() => null);
    }
  }, [apiMode]);

  const kitchenName = apiMode
    ? (publicStatus?.businessName?.trim() ?? "")
    : fallbackContact.kitchen;

  const addressText = apiMode
    ? publicStatus
      ? formatKitchenAddress(publicStatus)
      : ""
    : fallbackContact.address;

  const phoneText = apiMode ? (publicStatus?.supportPhone?.trim() ?? "") : fallbackContact.phone;
  const emailText = apiMode ? (publicStatus?.supportEmail?.trim() ?? "") : fallbackContact.email;

  const hasHours = Boolean(publicStatus?.openingTime?.trim() && publicStatus?.closingTime?.trim());
  const hoursText = apiMode
    ? publicStatus
      ? hasHours
        ? `${isStoreOpenNow(publicStatus) ? "Kitchen Open" : "Kitchen Closed"}: ${publicStatus.openingTime.trim()} – ${publicStatus.closingTime.trim()}${!publicStatus.timezone || publicStatus.timezone === "Asia/Kolkata" ? " (IST)" : ` (${publicStatus.timezone})`}`
        : isStoreOpenNow(publicStatus)
          ? "Kitchen Open Now"
          : "Kitchen Closed"
      : ""
    : `Kitchen Open: ${fallbackContact.hours}`;

  const messageValue = form.values["message"] ?? "";
  const showLocationRow = Boolean(kitchenName || addressText);
  const showSupportRow = Boolean(phoneText || hoursText);
  const showEmailRow = Boolean(emailText);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    const trimmedName = (form.values["name"] ?? "").trim();
    const trimmedPhone = (form.values["phone"] ?? "").trim();
    const trimmedOrderId = (form.values["orderId"] ?? "").trim();
    const trimmedMessage = messageValue.trim();

    const errors: Record<string, string> = {};
    if (!trimmedName) errors["name"] = "Enter your name.";
    if (!validIndianMobile(trimmedPhone)) {
      errors["phone"] = "Enter a valid Indian mobile number (e.g. +91 98765 43210).";
    }
    if (!trimmedMessage) {
      errors["message"] = "Enter your message.";
    } else if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
      errors["message"] = `Keep your message within ${MAX_MESSAGE_LENGTH} characters.`;
    }
    if (trimmedOrderId && !/^#?[A-Z0-9][A-Z0-9_-]{2,23}$/i.test(trimmedOrderId)) {
      errors["orderId"] = "Use an order ID such as #HOM-4099.";
    }

    form.setErrors(errors);
    if (Object.keys(errors).length) {
      setFeedback(null);
      return;
    }

    if (!isApiConfigured() && !shouldUseBackendApi()) {
      const msg = "Contact service requires backend API connectivity. Your message was NOT sent.";
      setFeedback({ tone: "error", text: msg });
      toast.error(msg);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFeedback(null);
    const idempotencyKey = idempotencyKeyRef.current ?? createIdempotencyKey();
    idempotencyKeyRef.current = idempotencyKey;

    try {
      const res = await contactService.submitInquiry(
        {
          name: trimmedName,
          phone: trimmedPhone,
          ...(trimmedOrderId ? { orderId: trimmedOrderId } : {}),
          message: trimmedMessage,
        },
        idempotencyKey,
      );

      idempotencyKeyRef.current = null;
      form.setValues({ name: "", phone: "", orderId: "", message: "" });
      form.setErrors({});

      if (res.emailSent) {
        const successMsg =
          "Your message has been submitted successfully. Our kitchen team will get back to you soon.";
        setFeedback({ tone: "success", text: successMsg });
        toast.success(successMsg);
      } else {
        setFeedback({ tone: "warning", text: res.message });
        toast.info(res.message);
      }
    } catch (error) {
      const errMsg =
        error instanceof Error
          ? error.message
          : "Unable to submit your inquiry right now. Please try again.";
      setFeedback({ tone: "error", text: errMsg });
      toast.error(errMsg);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-warm-cream text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <StorefrontHeader active="contact" compact />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full bg-warm-cream relative overflow-x-clip flex flex-col justify-between"
      >
        <ContactTopFoodDoodles />

        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-10 pt-8 sm:pt-12 pb-12 sm:pb-16 grid grid-cols-1 lg:grid-cols-[43fr_57fr] gap-8 lg:gap-10 xl:gap-12 items-start">
          {/* Left Column (~43%) */}
          <div className="flex flex-col gap-6">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-primary-yellow text-[#23150e] font-label text-xs font-semibold shadow-xs">
                <Icon name="headset" className="text-sm shrink-0" />
                <span>Customer Support</span>
              </span>

              <h1 className="font-display text-4xl sm:text-[42px] leading-tight font-bold text-[#2b1810] mt-3 inline-flex items-center flex-wrap">
                <span>
                  Get in <span className="text-primary-red">Touch</span>
                </span>
                <ContactHeadingAccent />
              </h1>

              <p className="font-body text-base text-[#5c4b43] mt-2 leading-relaxed max-w-md">
                Questions about an active order, allergens, or catering? Reach our kitchen team
                directly.
              </p>
              <ContactBrushUnderline />
            </div>

            {/* Contact Information Card */}
            <section
              aria-label="Kitchen contact details"
              className="rounded-3xl bg-white border border-[#f2e8dc] shadow-[0_6px_28px_rgba(61,32,20,0.06)] p-6 sm:p-7 flex flex-col gap-6"
            >
              {apiMode && publicSettingsState.loading && !publicStatus ? (
                <p role="status" className="font-body text-sm text-[#5c4b43]">
                  Loading kitchen contact details...
                </p>
              ) : null}

              {showLocationRow ? (
                <div className="flex items-start gap-4">
                  <span className="w-11 h-11 rounded-xl bg-light-primary-container text-primary-red flex items-center justify-center shrink-0">
                    <Icon name="location_on" filled className="text-xl" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-[#2b1810]">
                      {kitchenName || "Kitchen Location"}
                    </h2>
                    {addressText ? (
                      <p className="font-body text-sm text-[#5c4b43] mt-0.5 leading-snug break-words">
                        {addressText}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {showSupportRow ? (
                <div className="flex items-start gap-4">
                  <span className="w-11 h-11 rounded-xl bg-light-primary-container text-primary-red flex items-center justify-center shrink-0">
                    <Icon name="call" filled className="text-xl" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-[#2b1810]">
                      Support Line
                    </h2>
                    {phoneText ? (
                      <p className="font-body text-sm text-[#2b1810] tabular-nums mt-0.5">
                        <a
                          href={`tel:${phoneText.replace(/\s+/g, "")}`}
                          className="hover:text-primary-red transition-colors"
                        >
                          {phoneText}
                        </a>
                      </p>
                    ) : null}
                    {hoursText ? (
                      <p className="font-body text-xs text-[#5c4b43] mt-1 inline-flex items-center gap-1.5 flex-wrap">
                        <Icon name="schedule" className="text-sm text-primary-red shrink-0" />
                        <span>{hoursText}</span>
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {showEmailRow ? (
                <div className="flex items-start gap-4">
                  <span className="w-11 h-11 rounded-xl bg-light-primary-container text-primary-red flex items-center justify-center shrink-0">
                    <Icon name="mail" className="text-xl" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-[#2b1810]">Email</h2>
                    <p className="font-body text-sm text-[#5c4b43] mt-0.5 break-all">
                      <a
                        href={`mailto:${emailText}`}
                        className="hover:text-primary-red transition-colors"
                      >
                        {emailText}
                      </a>
                    </p>
                  </div>
                </div>
              ) : null}

              {!apiMode ||
              (!publicSettingsState.loading &&
                !showLocationRow &&
                !showSupportRow &&
                !showEmailRow) ? (
                !showLocationRow && !showSupportRow && !showEmailRow ? (
                  <p className="font-body text-sm text-[#5c4b43]">
                    Kitchen contact details have not been configured in Store Settings yet.
                  </p>
                ) : null
              ) : null}
            </section>

            {/* Red Promotional Brand Banner */}
            <div className="rounded-3xl bg-gradient-to-br from-[#b41c13] via-primary-red to-[#8f120b] shadow-md relative overflow-hidden px-6 py-5 sm:py-6 flex items-center justify-center min-h-[150px]">
              <ContactBannerAccentWave />
              <BrandLogo
                variant="sidebar"
                surface="red"
                compact
                className="!w-28 !h-28 sm:!w-32 sm:!h-32 relative z-10"
              />
              <ContactBannerRightBurst />
            </div>
          </div>

          {/* Right Column (~57%) — Contact Form Card */}
          <section className="rounded-3xl bg-white border border-[#f2e8dc] shadow-[0_8px_32px_rgba(61,32,20,0.08)] p-6 sm:p-8 relative overflow-hidden flex flex-col gap-6">
            <div className="relative z-10 flex items-start gap-4">
              <span className="w-12 h-12 rounded-2xl bg-light-primary-container text-primary-red flex items-center justify-center shrink-0">
                <Icon name="mail" className="text-2xl" />
              </span>
              <div>
                <h2 className="font-display text-2xl sm:text-[26px] font-bold text-[#2b1810] leading-tight">
                  Send Us a Message
                </h2>
                <p className="font-body text-sm text-[#5c4b43] mt-1">
                  We&apos;d love to hear from you. Share your query and we&apos;ll get back to you
                  soon.
                </p>
              </div>
            </div>

            <form
              noValidate
              onSubmit={(event) => void submit(event)}
              className="relative z-10 flex flex-col gap-5 pb-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-sm font-bold text-[#2b1810]">
                    Your Name{" "}
                    <span className="text-primary-red" aria-hidden="true">
                      *
                    </span>
                  </span>
                  <div className="relative flex items-center">
                    <span className="w-7 h-7 rounded-lg bg-light-primary-container text-primary-red flex items-center justify-center absolute left-2.5 pointer-events-none">
                      <Icon name="person" className="text-sm" />
                    </span>
                    <input
                      type="text"
                      required
                      aria-required="true"
                      maxLength={120}
                      placeholder="Enter your name"
                      className="min-h-11 min-w-0 w-full rounded-xl border border-[#e6dcd0] bg-white pl-12 pr-3.5 py-2.5 font-body text-body-md text-[#2b1810] focus:border-primary-red focus:ring-primary-red"
                      {...form.bind("name", "Your Name")}
                    />
                  </div>
                  <AuthError id={form.errorId("name")} message={form.errors["name"]} />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-sm font-bold text-[#2b1810]">
                    Mobile Number{" "}
                    <span className="text-primary-red" aria-hidden="true">
                      *
                    </span>
                  </span>
                  <div className="relative flex items-center">
                    <span className="w-7 h-7 rounded-lg bg-light-primary-container text-primary-red flex items-center justify-center absolute left-2.5 pointer-events-none">
                      <Icon name="call" className="text-sm" />
                    </span>
                    <input
                      type="tel"
                      required
                      aria-required="true"
                      maxLength={20}
                      placeholder="+91 98765 43210"
                      className="min-h-11 min-w-0 w-full rounded-xl border border-[#e6dcd0] bg-white pl-12 pr-3.5 py-2.5 font-body text-body-md text-[#2b1810] focus:border-primary-red focus:ring-primary-red"
                      {...form.bind("phone", "Mobile Number")}
                    />
                  </div>
                  <AuthError id={form.errorId("phone")} message={form.errors["phone"]} />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-sm font-bold text-[#2b1810]">
                  Order ID (Optional)
                </span>
                <div className="relative flex items-center">
                  <span className="w-7 h-7 rounded-lg bg-light-primary-container text-primary-red flex items-center justify-center absolute left-2.5 pointer-events-none">
                    <Icon name="clipboard" className="text-sm" />
                  </span>
                  <input
                    type="text"
                    maxLength={24}
                    placeholder="e.g. HOM-4299"
                    className="min-h-11 min-w-0 w-full rounded-xl border border-[#e6dcd0] bg-white pl-12 pr-3.5 py-2.5 font-body text-body-md text-[#2b1810] focus:border-primary-red focus:ring-primary-red"
                    {...form.bind("orderId", "Order ID (Optional)")}
                  />
                </div>
                <AuthError id={form.errorId("orderId")} message={form.errors["orderId"]} />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-sm font-bold text-[#2b1810]">
                  Message{" "}
                  <span className="text-primary-red" aria-hidden="true">
                    *
                  </span>
                </span>
                <div className="relative rounded-2xl border border-[#e6dcd0] bg-white focus-within:border-primary-red focus-within:ring-1 focus-within:ring-primary-red transition-colors">
                  <span className="w-7 h-7 rounded-lg bg-light-primary-container text-primary-red flex items-center justify-center absolute top-3 left-2.5 pointer-events-none">
                    <Icon name="sms" className="text-sm" />
                  </span>
                  <textarea
                    rows={5}
                    required
                    aria-required="true"
                    maxLength={MAX_MESSAGE_LENGTH}
                    placeholder="How can our kitchen team help?"
                    className="min-w-0 w-full rounded-2xl border-0 bg-transparent pl-12 pr-4 pt-3 pb-8 font-body text-body-md text-[#2b1810] focus:ring-0 resize-y"
                    {...form.bind("message", "Message")}
                  />
                  <span
                    aria-live="polite"
                    className="pointer-events-none select-none absolute bottom-2.5 right-3.5 font-body text-xs text-[#6b5a52] tabular-nums"
                  >
                    {messageValue.length} / {MAX_MESSAGE_LENGTH}
                  </span>
                </div>
                <AuthError id={form.errorId("message")} message={form.errors["message"]} />
              </label>

              {feedback ? (
                <p
                  role={feedback.tone === "error" ? "alert" : "status"}
                  className={`rounded-xl border px-4 py-2.5 font-body text-sm ${
                    feedback.tone === "success"
                      ? "border-[#b7e4c7] bg-[#edf9f0] text-[#14532d]"
                      : feedback.tone === "error"
                        ? "border-error/30 bg-light-primary-container text-error"
                        : "border-[#f5d5a7] bg-[#fff4e5] text-[#6b4000]"
                  }`}
                >
                  {feedback.text}
                </p>
              ) : null}

              <div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-12 w-full sm:w-fit px-8 py-3 rounded-full bg-primary-red hover:bg-[#b0251b] text-white font-label text-base font-semibold inline-flex items-center justify-center gap-2.5 shadow-sm transition-colors disabled:opacity-60"
                >
                  <Icon name="send" className="text-base text-white" />
                  <span>{submitting ? "Sending..." : "Send Message"}</span>
                </button>
              </div>
            </form>

            <ContactFormCornerWave />
          </section>
        </div>

        <ContactPageBottomWave />
      </main>

      <StorefrontFooter />
    </div>
  );
}
