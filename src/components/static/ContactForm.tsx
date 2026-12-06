"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Copy, Mail, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SelectField, TextArea, TextField } from "@/components/ui/Field";
import { useCatalogRevision } from "@/lib/backend/use-catalog-revision";
import { brand, getProduct } from "@/lib/catalog";
import { required, validateEmail, validateName, validatePhone, type FieldError } from "@/lib/validation";

const TOPICS = [
  { value: "general", label: "General question about the range" },
  { value: "custom", label: "Custom size, layout or schedule board" },
  { value: "order", label: "An order, dispatch or delivery" },
  { value: "returns", label: "Returns, damage on arrival or refund" }
];

interface FormState {
  name: string;
  email: string;
  phone: string;
  organisation: string;
  topic: string;
  message: string;
}

const EMPTY: FormState = { name: "", email: "", phone: "", organisation: "", topic: TOPICS[0].value, message: "" };

/**
 * Formats and dispatches a structured buyer enquiry directly to Plusmark's
 * WhatsApp or email support desk without losing entered details.
 */
export function ContactForm({ prefill }: { prefill?: { topic?: string; message?: string } }) {
  return (
    <Suspense fallback={<ContactFormBody prefill={prefill} />}>
      <ContactFormWithParams fallbackPrefill={prefill} />
    </Suspense>
  );
}

function ContactFormWithParams({ fallbackPrefill }: { fallbackPrefill?: { topic?: string; message?: string } }) {
  const searchParams = useSearchParams();
  const rev = useCatalogRevision();
  const slug = searchParams.get("product")?.trim() ?? "";
  const size = searchParams.get("size")?.trim() ?? "";
  const qtyRaw = searchParams.get("quantity")?.trim() ?? "";
  const quantity = /^\d+$/.test(qtyRaw) ? qtyRaw : "";
  const product = slug ? getProduct(slug) : undefined;
  void rev;

  const queryPrefill = product
    ? {
        topic: "custom",
        message: [
          `I would like a quotation for ${product.name}.`,
          size ? `Size: ${size}.` : "",
          quantity ? `Quantity: ${quantity}.` : "",
          "Delivery city:"
        ]
          .filter(Boolean)
          .join("\n")
      }
    : fallbackPrefill;

  return <ContactFormBody prefill={queryPrefill} />;
}

function ContactFormBody({ prefill }: { prefill?: { topic?: string; message?: string } }) {
  const [dirty, setDirty] = useState(false);
  const [form, setForm] = useState<FormState>(() => ({
    ...EMPTY,
    topic: prefill?.topic && TOPICS.some((topic) => topic.value === prefill.topic) ? prefill.topic : EMPTY.topic,
    message: prefill?.message ?? EMPTY.message
  }));

  useEffect(() => {
    if (dirty || !prefill?.message) return;
    setForm((current) => ({
      ...current,
      topic: prefill.topic && TOPICS.some((topic) => topic.value === prefill.topic) ? prefill.topic : current.topic,
      message: prefill.message ?? current.message
    }));
  }, [dirty, prefill?.topic, prefill?.message]);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [prepared, setPrepared] = useState<{ summary: string; topicLabel: string; formattedBody: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const errorFor = (field: keyof FormState) => errors.find((e) => e.field === field)?.message ?? null;

  const update = (field: keyof FormState) => (value: string) => {
    setDirty(true);
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => current.filter((e) => e.field !== field));
  };

  function validate(): FieldError[] {
    const next: FieldError[] = [];
    const push = (field: string, message: string | null) => {
      if (message) next.push({ field, message });
    };
    push("name", validateName(form.name, "Your name"));
    push("email", validateEmail(form.email));
    push("phone", validatePhone(form.phone, { optional: true }));
    push("message", required(form.message, "Your message"));
    return next;
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (found.length > 0) {
      setPrepared(null);
      return;
    }
    const topicLabel = TOPICS.find((t) => t.value === form.topic)?.label ?? "General enquiry";
    const lines = [
      `Topic: ${topicLabel}`,
      `Name: ${form.name.trim()}`,
      form.organisation.trim() ? `Organisation: ${form.organisation.trim()}` : null,
      `Email: ${form.email.trim()}`,
      form.phone.trim() ? `Phone: ${form.phone.trim()}` : null,
      "",
      form.message.trim()
    ].filter((line): line is string => line !== null);

    setPrepared({
      summary: `${topicLabel} — ${form.name.trim()}${form.organisation.trim() ? ` (${form.organisation.trim()})` : ""}`,
      topicLabel,
      formattedBody: lines.join("\n")
    });
    setCopied(false);
  }

  const copyMessage = async () => {
    if (!prepared) return;
    try {
      await navigator.clipboard.writeText(prepared.formattedBody);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {prepared ? (
        <div role="status" className="flex flex-col gap-4 rounded-md border border-success/30 bg-success-wash p-5">
          <div>
            <p className="font-sans text-h4 font-semibold leading-snug text-ink">Ready to send to the Plusmark desk</p>
            <p className="mt-1 text-body-sm leading-relaxed text-muted">
              {prepared.summary}. Choose WhatsApp or email below to send your pre-filled requirement straight to our Ahmedabad team.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <a
              href={`https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(prepared.formattedBody)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 text-body-sm font-semibold text-onprimary transition-colors hover:bg-primary-strong"
            >
              <MessageCircle className="size-4" aria-hidden />
              Send on WhatsApp
            </a>
            <a
              href={`mailto:${brand.email}?subject=${encodeURIComponent(`Plusmark: ${prepared.topicLabel}`)}&body=${encodeURIComponent(prepared.formattedBody)}`}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-line-strong bg-surface px-4 text-body-sm font-medium text-ink transition-colors hover:border-ink/45 hover:bg-subtle"
            >
              <Mail className="size-4" aria-hidden />
              Open in Email
            </a>
            <Button type="button" variant="secondary" size="md" onClick={() => void copyMessage()}>
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? "Copied" : "Copy text"}
            </Button>
          </div>
          <div className="border-t border-success/20 pt-3">
            <Button
              variant="quiet"
              size="sm"
              className="h-9"
              onClick={() => {
                setPrepared(null);
              }}
            >
              Edit message
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Your name"
              required
              autoComplete="name"
              value={form.name}
              onChange={(e) => update("name")(e.target.value)}
              error={errorFor("name")}
            />
            <TextField
              label="Email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@email.com"
              value={form.email}
              onChange={(e) => update("email")(e.target.value)}
              error={errorFor("email")}
            />
            <TextField
              label="Phone"
              type="tel"
              optional
              autoComplete="tel"
              inputMode="tel"
              placeholder="10-digit mobile"
              hint={
                <>
                  <span className="sm:hidden">Only if we need to call back.</span>
                  <span className="hidden sm:inline">Helps if we need to call you back.</span>
                </>
              }
              value={form.phone}
              onChange={(e) => update("phone")(e.target.value)}
              error={errorFor("phone")}
            />
            <TextField
              label="Organisation (optional)"
              optional
              autoComplete="organization"
              value={form.organisation}
              onChange={(e) => update("organisation")(e.target.value)}
            />
          </div>

          <SelectField
            label="What is this about?"
            options={TOPICS}
            value={form.topic}
            onChange={(e) => update("topic")(e.target.value)}
          />

          <TextArea
            label="Message"
            required
            rows={6}
            placeholder="Board type, size and quantity. Add a sketch for custom boards."
            hint={
              <>
                <span className="sm:hidden">For schedule boards, include sizes and a sketch.</span>
                <span className="hidden sm:inline">For schedule boards, Plusmark asks for quantity, sizes and a layout note or sketch.</span>
              </>
            }
            value={form.message}
            onChange={(e) => update("message")(e.target.value)}
            error={errorFor("message")}
          />

          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" className="h-12 w-full sm:w-auto lg:h-11">Prepare &amp; send message</Button>
            <p className="hidden text-caption text-muted sm:block">No account needed. Fields marked * are required.</p>
          </div>

          {errors.length > 0 && (
            <div role="alert" className="rounded-sm border border-danger/30 bg-danger-wash px-4 py-3">
              <p className="text-body-sm font-medium text-danger">
                {errors.length} {errors.length === 1 ? "field needs" : "fields need"} attention
              </p>
              <ul className="mt-1 list-disc pl-5 text-caption text-muted">
                {errors.map((error) => (
                  <li key={error.field}>{error.message}</li>
                ))}
              </ul>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
