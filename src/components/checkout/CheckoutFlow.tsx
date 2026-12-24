"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Info, Plus, ShieldAlert, ShieldCheck, TriangleAlert, X } from "lucide-react";
import { OrderSummary } from "@/components/checkout/OrderSummary";
import { CaptchaField } from "@/components/account/CaptchaField";
import { PaymentStep, resolveCheckoutPaymentChoice, type PaymentChoice } from "@/components/checkout/PaymentStep";
import { allLinesPriced, checkCoupon, clearDraft, localId, nextOrderReference, readDraft, writeDraft, type CheckoutDraft } from "@/components/checkout/cart-support";
import { useLiveCoupons } from "@/components/checkout/coupon-store";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CheckboxField, PhoneField, TextField } from "@/components/ui/Field";
import { ProductImage } from "@/components/ui/ProductImage";
import { EmptyState, Notice, Skeleton } from "@/components/ui/States";
import { Breadcrumbs } from "@/components/ui/Nav";
import { useCatalogRevision } from "@/lib/backend/use-catalog-revision";
import { clearBuyNowItem, readBuyNowItem, resolveBuyNowView } from "@/lib/buy-now";
import { resolveProductGallery } from "@/lib/catalog";
import { DEMO_PRICING_LABEL, PRICES_ARE_LIVE, PRICES_INCLUDE_GST } from "@/lib/config";
import { formatInr, variantLabel } from "@/lib/format";
import { orderDetailHref } from "@/lib/order-links";
import { productPath } from "@/lib/product-urls";
import { computeTotals, gstBreakdownByRate } from "@/lib/pricing";
import { formatPincodeHint, lookupPincode, type PincodePlace } from "@/lib/pincode";
import { validateEmail, validateName, validatePhone, validatePincode } from "@/lib/validation";
import { startRazorpayCheckout } from "@/lib/payments/razorpay-checkout";
import { getOrderByReference, guestTokenFor, readGuestAddress, rememberGuestAddress, saveOrder } from "@/lib/supabase/account";
import { useServerQuote } from "@/components/checkout/useServerQuote";
import { CouponControl } from "@/components/checkout/CouponControl";
import { fetchPublicSettings, quoteCart, quoteLinesFrom } from "@/lib/backend/storefront";
import { getLiveCheckoutGstConfig, normalizeCheckoutGstConfig, STOREFRONT_CHECKOUT_GST_KEY } from "@/lib/storefront-flags";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { trackStoreEvent } from "@/lib/analytics";
import { requireSupabaseBrowserClient } from "@/lib/supabase/client";
import { useCart } from "@/state/cart";
import { useSession } from "@/state/session";
import { useToast } from "@/state/toast";
import type { AddressBookEntry, CartLine, Coupon, Order, ShippingMethod } from "@/types";

interface CheckoutFields {
  fullName: string;
  phone: string;
  email: string;
  pincode: string;
  line1: string;
  landmark: string;
  city: string;
  state: string;
}

const EMPTY_FIELDS: CheckoutFields = {
  fullName: "",
  phone: "",
  email: "",
  pincode: "",
  line1: "",
  landmark: "",
  city: "",
  state: ""
};

const FIELD_IDS: Record<keyof CheckoutFields, string> = {
  fullName: "checkout-name",
  phone: "checkout-phone",
  email: "checkout-email",
  pincode: "checkout-pincode",
  line1: "checkout-line1",
  landmark: "checkout-landmark",
  city: "checkout-city",
  state: "checkout-state"
};

const FOCUS_ORDER: (keyof CheckoutFields)[] = ["phone", "fullName", "email", "pincode", "city", "state", "line1"];

const FORM_STORAGE_KEY = "plusmark.checkout.fields.v1";
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

type FieldErrors = Partial<Record<keyof CheckoutFields, string | null>>;

type PinStatus =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "found"; place: PincodePlace }
  | { state: "not_found" }
  | { state: "unavailable" };

/**
 * One-page checkout. Only the information a courier actually needs is asked
 * for, in the order it is needed; prices, freight, stock and tax stay
 * server-authoritative and nothing is charged from this page.
 */
/** Signed-in customers go to their account; guests get a private tracking link. */
function orderLink(placed: Order): string {
  return placed.customerId
    ? orderDetailHref(placed.id)
    : `/track-order?order=${encodeURIComponent(placed.reference)}&token=${encodeURIComponent(guestTokenFor(placed.id) ?? "")}`;
}

export function CheckoutFlow() {
  const cart = useCart();
  const session = useSession();
  const toast = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBuyNow = searchParams.get("mode") === "buy-now";
  const catalogRevision = useCatalogRevision();

  const [buyNowLine, setBuyNowLine] = useState<CartLine | null>(null);
  const [buyNowHydrated, setBuyNowHydrated] = useState(false);
  const [buyNowCoupon, setBuyNowCoupon] = useState<string | null>(null);

  useEffect(() => {
    if (!isBuyNow) {
      setBuyNowLine(null);
      setBuyNowCoupon(null);
      setBuyNowHydrated(true);
      return;
    }
    setBuyNowLine(readBuyNowItem());
    setBuyNowHydrated(true);
  }, [isBuyNow]);

  const buyNowView = useMemo(
    () => (isBuyNow ? resolveBuyNowView(buyNowLine) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isBuyNow, buyNowLine, catalogRevision]
  );
  const checkoutViews = useMemo(
    () => (isBuyNow ? (buyNowView ? [buyNowView] : []) : cart.views),
    [isBuyNow, buyNowView, cart.views]
  );
  const checkoutCount = useMemo(
    () => checkoutViews.reduce((sum, line) => sum + line.quantity, 0),
    [checkoutViews]
  );
  const checkoutCoupon = isBuyNow ? buyNowCoupon : cart.couponCode;
  const checkoutReady = isBuyNow ? buyNowHydrated && cart.hydrated : cart.hydrated;

  const [fields, setFields] = useState<CheckoutFields>(EMPTY_FIELDS);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [useSaved, setUseSaved] = useState(false);
  const [landmarkOpen, setLandmarkOpen] = useState(false);
  const [keepAddress, setKeepAddress] = useState(true);
  const [payment, setPayment] = useState<PaymentChoice>("razorpay");
  const [codEnabled, setCodEnabled] = useState(false);
  const [codFeeInr, setCodFeeInr] = useState(0);
  const [pinStatus, setPinStatus] = useState<PinStatus>({ state: "idle" });
  const [placing, setPlacing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [placedReference, setPlacedReference] = useState<string | null>(null);
  const [openingPayment, setOpeningPayment] = useState<{ reference: string; id: string } | null>(null);
  const [recovery, setRecovery] = useState<CheckoutDraft | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [allowCustomerGstin, setAllowCustomerGstin] = useState(() => getLiveCheckoutGstConfig().allowCustomerGstin);
  const [wantGstInvoice, setWantGstInvoice] = useState(false);
  const [gstin, setGstin] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [gstError, setGstError] = useState<string | null>(null);
  const initialised = useRef(false);
  const manualOverride = useRef(false);
  const checkoutTrackedRef = useRef(false);

  useEffect(() => {
    if (checkoutTrackedRef.current || !checkoutReady || checkoutViews.length === 0) return;
    checkoutTrackedRef.current = true;
    trackStoreEvent({ eventType: "begin_checkout", path: isBuyNow ? "/checkout?mode=buy-now" : "/checkout", quantity: checkoutCount });
  }, [checkoutReady, checkoutViews.length, checkoutCount, isBuyNow]);

  const couponFeed = useLiveCoupons();
  const online = {
    enabled: isSupabaseConfigured,
    reason: "Online payment is not available on this deployment. Cash on delivery is still available."
  };

  const signedIn = Boolean(session.user);
  const accountEmail = session.account?.email ?? session.user?.email ?? "";
  const savedAddress = useMemo<AddressBookEntry | null>(() => {
    const list = session.account?.addresses ?? [];
    return list.find((entry) => entry.isDefaultShipping) ?? list[0] ?? null;
  }, [session.account]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let alive = true;
    void (async () => {
      try {
        const { data } = await requireSupabaseBrowserClient()
          .from("site_content")
          .select("value")
          .eq("key", STOREFRONT_CHECKOUT_GST_KEY)
          .maybeSingle();
        if (!alive) return;
        if (data?.value) setAllowCustomerGstin(normalizeCheckoutGstConfig(data.value).allowCustomerGstin);
      } catch {
        /* ignore offline / unset */
      }
      try {
        const pub = await fetchPublicSettings();
        if (!alive) return;
        setCodEnabled(pub.codEnabled);
        setCodFeeInr(pub.codFeeInr);
        setPayment((cur) => resolveCheckoutPaymentChoice(cur, pub.codEnabled, isSupabaseConfigured));
      } catch {
        /* keep prepaid default */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  /* Prefill saved address automatically (even if an older partial name/phone draft exists in sessionStorage),
     and also catch accounts whose addresses finish resolving right after initial mount. */
  useEffect(() => {
    if (!session.hydrated || session.accountLoading) return;
    const account = session.account;
    const preferred = account ? account.addresses.find((a) => a.isDefaultShipping) ?? account.addresses[0] ?? null : null;

    if (!initialised.current) {
      initialised.current = true;
      const stored = readFieldsDraft();
      const guestSaved = !account ? readGuestAddress() : null;

      if (preferred) {
        const hasDifferentManualDraft = Boolean(stored && hasAddressLines(stored) && !matchesSavedAddress(stored, preferred));
        if (hasDifferentManualDraft && stored) {
          manualOverride.current = true;
          setFields({ ...stored, email: account?.email ?? stored.email });
          if (stored.landmark) setLandmarkOpen(true);
          return;
        }
        setUseSaved(true);
        setFields({
          ...EMPTY_FIELDS,
          fullName: account?.fullName ?? preferred.recipientName,
          phone: digitsOnly(preferred.phone),
          email: account?.email ?? ""
        });
        clearFieldsDraft();
        return;
      }

      if (stored) {
        const hasTyped = Boolean(stored.phone || stored.fullName || hasAddressLines(stored));
        if (hasTyped || !guestSaved) {
          setFields({ ...stored, email: account ? account.email : stored.email });
          if (stored.landmark) setLandmarkOpen(true);
          return;
        }
      }
      if (guestSaved) {
        setFields({ ...EMPTY_FIELDS, ...guestSaved });
        if (guestSaved.landmark) setLandmarkOpen(true);
        return;
      }
      if (account) {
        setFields({
          ...EMPTY_FIELDS,
          fullName: account.fullName,
          phone: digitsOnly(account.phone ?? ""),
          email: account.email
        });
      }
      return;
    }

    if (preferred && !useSaved && !manualOverride.current && !hasAddressLines(fields)) {
      setUseSaved(true);
      setFields({
        ...EMPTY_FIELDS,
        fullName: account?.fullName ?? preferred.recipientName,
        phone: digitsOnly(preferred.phone),
        email: account?.email ?? ""
      });
      clearFieldsDraft();
    }
  }, [session.hydrated, session.accountLoading, session.account, useSaved, fields]);

  /* The draft survives a refresh or an accidental back button, tab-only. Only save manual edits. */
  useEffect(() => {
    if (!initialised.current) return;
    if (useSaved) {
      clearFieldsDraft();
      return;
    }
    writeFieldsDraft(fields);
  }, [fields, useSaved]);

  useEffect(() => {
    if (isBuyNow || !cart.hydrated) return;
    if (cart.lines.length === 0) {
      setRecovery(readDraft());
      return;
    }
    setRecovery(null);
    writeDraft({
      savedAt: new Date().toISOString(),
      lines: cart.lines.map((line) => ({ productId: line.productId, variantId: line.variantId, colour: line.colour ?? null, quantity: line.quantity })),
      contact: { email: "", fullName: "", phone: "" },
      shippingMethodId: cart.shippingMethod.id
    });
  }, [isBuyNow, cart.hydrated, cart.lines, cart.shippingMethod.id]);

  useEffect(() => {
    if (!placedReference) return;
    router.replace(`/order-confirmation?ref=${encodeURIComponent(placedReference)}`);
  }, [placedReference, router]);

  /* India Post lookup, debounced. A failure only means manual entry. */
  useEffect(() => {
    if (useSaved) return;
    const pincode = fields.pincode;
    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      setPinStatus({ state: "idle" });
      return;
    }

    const controller = new AbortController();
    setPinStatus({ state: "checking" });
    const timer = window.setTimeout(() => {
      void lookupPincode(pincode, controller.signal).then((result) => {
        if (controller.signal.aborted) return;
        if (result.status === "found") {
          setPinStatus({ state: "found", place: result.place });
          setFields((current) =>
            current.pincode === pincode
              ? { ...current, city: result.place.district, state: result.place.state }
              : current
          );
          setErrors((current) => ({ ...current, city: null, state: null }));
        } else {
          setPinStatus({ state: result.status });
        }
      });
    }, 350);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [fields.pincode, useSaved]);

  const coupon = useMemo(() => {
    if (!checkoutCoupon) return null;
    const check = checkCoupon(checkoutCoupon);
    return check.kind === "valid" ? check.coupon : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutCoupon, couponFeed.coupons]);

  const estimate = useMemo(
    () => computeTotals({ lines: checkoutViews, coupon, shippingMethod: cart.shippingMethod }),
    [checkoutViews, coupon, cart.shippingMethod]
  );

  // The server prices the checkout lines for the delivery state and payment method; the estimate is the fallback.
  const deliveryState = (useSaved ? savedAddress?.state : fields.state)?.trim() || null;
  const quoteEmail = (signedIn ? accountEmail : fields.email).trim().toLowerCase() || null;
  const { quote } = useServerQuote({
    views: checkoutViews,
    couponCode: checkoutCoupon,
    state: deliveryState,
    email: quoteEmail,
    paymentMethod: payment === "razorpay" ? "razorpay" : "cod"
  });
  const totals = quote?.totals ?? estimate;

  const estimateRows = useMemo(
    () => gstBreakdownByRate({ lines: checkoutViews, discountInr: totals.discountInr }),
    [checkoutViews, totals.discountInr]
  );
  const gstRows = quote?.gstRows ?? estimateRows;
  const summaryShipping: ShippingMethod = quote
    ? {
      ...cart.shippingMethod,
      name: quote.codFeeInr > 0 ? `${cart.shippingMethod.name} + cash on delivery fee` : cart.shippingMethod.name,
      priceInr: quote.totals.shippingInr
    }
    : cart.shippingMethod;
  const summaryCoupon = quote?.coupon?.applied
    ? ({ code: quote.coupon.code, description: "" } as unknown as Coupon)
    : coupon;

  const priced = allLinesPriced(checkoutViews);

  const onlineBlockedReason = !online.enabled
    ? online.reason
    : totals.totalInr === null
      ? "The payable amount could not be confirmed yet. Please try again in a moment, or choose cash on delivery."
      : "";
  const onlineReady = onlineBlockedReason === "";

  const pinHint =
    pinStatus.state === "checking"
      ? "Checking PIN serviceability…"
      : pinStatus.state === "found"
        ? formatPincodeHint(pinStatus.place)
        : pinStatus.state === "not_found"
          ? "No postal record found for this PIN. Check it, or fill city and state manually."
          : pinStatus.state === "unavailable"
            ? "PIN lookup is unavailable right now. City and state remain editable."
            : "City and state fill in from the PIN; you can always edit them.";

  const updateField = (name: keyof CheckoutFields, value: string) => {
    setFields((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: null }));
    setSubmitError(null);
  };

  const validateField = (name: keyof CheckoutFields): string | null => {
    switch (name) {
      case "phone":
        return validatePhone(fields.phone) ? "Enter a 10-digit mobile number starting with 6, 7, 8 or 9." : null;
      case "fullName":
        return validateName(fields.fullName, "Full name");
      case "email":
        return signedIn ? null : validateEmail(fields.email);
      case "pincode":
        return validatePincode(fields.pincode);
      case "line1": {
        const value = fields.line1.trim();
        if (!value) return "Add the house or building number and street.";
        if (value.length < 5) return "Add a little more detail — house number and street.";
        return null;
      }
      case "city":
        return fields.city.trim() ? null : "Add the city or district.";
      case "state":
        return fields.state.trim() ? null : "Add the state.";
      default:
        return null;
    }
  };

  const blurField = (name: keyof CheckoutFields) => {
    setErrors((current) => ({ ...current, [name]: validateField(name) }));
  };

  const validateAll = (): FieldErrors => {
    const next: FieldErrors = {};
    for (const name of FOCUS_ORDER) next[name] = validateField(name);
    return next;
  };

  const focusField = (name: keyof CheckoutFields) => {
    window.requestAnimationFrame(() => {
      const element = document.getElementById(FIELD_IDS[name]);
      element?.scrollIntoView({ behavior: "smooth", block: "center" });
      element?.focus({ preventScroll: true });
    });
  };

  const shippingAddress = (): AddressBookEntry => {
    if (useSaved && savedAddress) return savedAddress;
    return {
      id: localId("addr"),
      label: "Home",
      recipientName: fields.fullName.trim(),
      phone: fields.phone,
      line1: fields.line1.trim(),
      line2: null,
      landmark: fields.landmark.trim() || null,
      city: fields.city.trim(),
      state: fields.state.trim(),
      pincode: fields.pincode.trim(),
      isDefaultShipping: true,
      isDefaultBilling: true
    };
  };

  const restoreCart = () => {
    if (!recovery) return;
    let added = 0;
    for (const line of recovery.lines) {
      const result = cart.add({ productId: line.productId, variantId: line.variantId, colour: line.colour ?? null, quantity: line.quantity });
      if (result.ok) added += 1;
    }
    if (added === 0) {
      toast.push("Those lines can no longer be added — the catalogue may have changed.", "error");
      return;
    }
    setRecovery(null);
    clearDraft();
    toast.push(`${added} line${added === 1 ? "" : "s"} put back into your cart.`, "success");
  };

  const place = async () => {
    if (placing) return;
    setSubmitError(null);

    if (!priced) {
      setSubmitError("The cart holds a line without a price, so no order can be recorded.");
      return;
    }
    if (payment === "cod" && !codEnabled) {
      setPayment("razorpay");
      setSubmitError("Cash on delivery is currently disabled. Please pay online.");
      return;
    }
    if (payment === "razorpay" && !onlineReady) {
      setSubmitError(onlineBlockedReason || "Online payment is not enabled. Choose cash on delivery.");
      return;
    }
    if (!useSaved) {
      const checked = validateAll();
      setErrors(checked);
      const firstInvalid = FOCUS_ORDER.find((name) => checked[name]);
      if (firstInvalid) {
        setSubmitError("Check the highlighted fields.");
        focusField(firstInvalid);
        return;
      }
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setSubmitError("You appear to be offline. Reconnect and try again.");
      return;
    }

    const cleanGstin = gstin.trim().toUpperCase();
    const cleanBusinessName = businessName.trim();
    if (allowCustomerGstin && wantGstInvoice) {
      if (!GSTIN_PATTERN.test(cleanGstin)) {
        setGstError("Enter a valid 15-character GSTIN (e.g. 24AABCU9603R1ZM).");
        setSubmitError("Check your GSTIN details.");
        return;
      }
      if (!cleanBusinessName) {
        setGstError("Add your business / legal name for the GST Tax Invoice.");
        setSubmitError("Check your GSTIN details.");
        return;
      }
    }

    setPlacing(true);
    try {
      const shipAddress = shippingAddress();
      const billAddress: AddressBookEntry =
        allowCustomerGstin && wantGstInvoice
          ? { ...shipAddress, businessName: cleanBusinessName, gstin: cleanGstin }
          : shipAddress;
      const reference = nextOrderReference(session.orders);

      const order: Order = {
        id: localId("o"),
        reference,
        customerId: session.account?.id ?? null,
        email: (signedIn ? accountEmail : fields.email).trim().toLowerCase(),
        placedAt: new Date().toISOString(),
        status: payment === "razorpay" ? "payment_pending" : "confirmed",
        paymentStatus: payment === "razorpay" ? "pending" : "unpaid",
        paymentMethod: payment === "razorpay" ? "razorpay" : "cod_placeholder",
        lines: checkoutViews.flatMap((line) => {
          if (!line.variant || line.variant.priceInr === null || line.lineTotalInr === null) return [];
          return [
            {
              id: line.id,
              name: line.product.name,
              slug: line.product.slug,
              variantLabel: `${variantLabel(line.variant)}${line.colour ? ` · ${line.colour}` : ""}`,
              sku: line.variant.sku,
              variantId: line.variant.id,
              colour: line.colour ?? null,
              quantity: line.quantity,
              unitPriceInr: line.variant.priceInr,
              lineTotalInr: line.lineTotalInr
            }
          ];
        }),
        totals,
        shippingAddress: shipAddress,
        billingAddress: billAddress,
        shipment: null,
        couponCode: checkoutCoupon,
        shippingMethodId: cart.shippingMethod.id,
        isDemo: !isSupabaseConfigured
      };

      /* The server prices and records the order for guests and signed-in customers alike. */
      const placed = isSupabaseConfigured ? await saveOrder(order, { captchaToken: captchaToken ?? undefined }) : order;
      session.placeOrder(placed);

      if (session.account && !useSaved && keepAddress) {
        try {
          await session.saveAddress({ ...shipAddress, isDefaultShipping: true, isDefaultBilling: true });
        } catch {
          /* The order is already recorded; the address can still be added later. */
        }
      } else if (!session.account && keepAddress) {
        rememberGuestAddress({
          fullName: fields.fullName.trim(),
          phone: fields.phone.trim(),
          email: fields.email.trim().toLowerCase(),
          pincode: fields.pincode.trim(),
          line1: fields.line1.trim(),
          landmark: fields.landmark.trim(),
          city: fields.city.trim(),
          state: fields.state.trim()
        });
      }

      clearFieldsDraft();
      if (isBuyNow) {
        clearBuyNowItem();
        setBuyNowCoupon(null);
      } else {
        clearDraft();
        cart.clear();
      }
      cart.rememberPlacedOrder(placed.id);

      if (payment === "razorpay") {
        setOpeningPayment({ reference: placed.reference, id: placed.id });
        toast.push(`Order ${placed.reference} saved. Opening secure Razorpay checkout.`, "success");
        try {
          const outcome = await startRazorpayCheckout({
            orderId: placed.id,
            onPaid: (result) => {
              toast.push(`Payment confirmed for ${result.reference}.`, "success");
              setPlacedReference(result.reference);
              void getOrderByReference(result.reference)
                .then((fresh) => {
                  if (fresh) session.placeOrder(fresh);
                })
                .catch(() => undefined);
            }
          });
          if (outcome === "dismissed") {
            toast.push(
              `Payment was closed before it completed. Order ${placed.reference} is saved as payment pending.`,
              "error"
            );
            router.push(orderLink(placed));
          }
        } catch (reason) {
          toast.push(
            `${reason instanceof Error ? reason.message : "The payment could not be completed."} Order ${placed.reference} is saved as payment pending.`,
            "error"
          );
          router.push(orderLink(placed));
        }
        return;
      }

      setPlacedReference(placed.reference);
      toast.push(
        session.user ? `Order ${placed.reference} saved to your account.` : `Order ${placed.reference} placed. A confirmation email is on its way.`,
        "success"
      );
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? `The order could not be recorded: ${error.message}. Nothing was submitted, so try again.`
          : "The order could not be recorded. Nothing was submitted, so try again."
      );
    } finally {
      setPlacing(false);
    }
  };

  if (!checkoutReady) return <CheckoutSkeleton />;

  if (placedReference) return <PlacedPanel reference={placedReference} signedIn={signedIn} email={fields.email.trim().toLowerCase()} />;

  if (openingPayment) return <OpeningPaymentPanel order={openingPayment} />;

  if (checkoutViews.length === 0) {
    if (isBuyNow) {
      return (
        <div className="pm-shell py-2xl lg:py-3xl">
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Checkout" }]} />
          <h1 className="mt-md font-display text-h1 font-extrabold text-ink">Buy Now checkout</h1>
          <div className="mt-2xl flex flex-col items-start gap-4">
            <EmptyState
              title="No Buy Now item is selected"
              body="Pick a product size and tap Buy Now to check out just that item without touching your saved cart."
              action={{ label: "Browse the catalogue", href: "/shop" }}
              icon={<Info className="size-6" aria-hidden />}
            />
            {cart.count > 0 && (
              <ButtonLink href="/checkout" variant="secondary" className="rounded-full">
                Checkout your saved cart ({cart.count} {cart.count === 1 ? "item" : "items"})
              </ButtonLink>
            )}
          </div>
        </div>
      );
    }

    if (recovery && recovery.lines.length > 0) {
      return (
        <div className="pm-shell py-2xl lg:py-3xl">
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Checkout" }]} />
          <h1 className="mt-md font-display text-h1 font-extrabold text-ink">Checkout</h1>
          <div className="mt-2xl">
            <Notice tone="warning" title="Your cart is empty, but this browser still holds the lines you checked out with" icon={<TriangleAlert className="size-4" aria-hidden />}>
              The cart record was cleared — a completed order clears it, and a storage reset can too. Put the lines back
              and start again. Nothing was lost on a Plusmark server: the cart only ever lived in this browser.
              <ul className="mt-2 list-disc pl-5">
                {recovery.lines.map((line) => (
                  <li key={line.variantId} className="tabular text-caption">
                    {line.productId} · {line.variantId.split("--")[1]?.replace(/-/g, " ")}
                    {line.colour ? ` · ${line.colour}` : ""} · ×{line.quantity}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={restoreCart}>
                  Put these lines back
                </Button>
                <ButtonLink href="/shop" size="sm" variant="secondary">
                  Start a new cart
                </ButtonLink>
              </div>
            </Notice>
          </div>
        </div>
      );
    }

    return (
      <div className="pm-shell py-2xl lg:py-3xl">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Checkout" }]} />
        <h1 className="mt-md font-display text-h1 font-extrabold text-ink">Checkout</h1>
        <div className="mt-2xl">
          <EmptyState
            title="There is nothing to check out"
            body="A cart has to hold at least one priced line before the delivery details make sense."
            action={{ label: "Browse the catalogue", href: "/shop" }}
            icon={<Info className="size-6" aria-hidden />}
          />
        </div>
      </div>
    );
  }

  if (!priced) {
    return (
      <div className="pm-shell py-2xl lg:py-3xl">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Checkout" }]} />
        <h1 className="mt-md font-display text-h1 font-extrabold text-ink">Checkout</h1>
        <div className="mt-2xl flex flex-col gap-lg">
          <Notice tone="danger" title="Checkout is blocked: a line has no price" icon={<ShieldAlert className="size-4" aria-hidden />}>
            Plusmark requires a confirmed online price for every item before checkout. Update that size on the product page,
            or ask Plusmark to quote the exact size.
            <div className="mt-3 flex flex-wrap gap-2">
              <ButtonLink href="/cart" size="sm" variant="secondary">
                Back to the cart
              </ButtonLink>
              <ButtonLink href="/contact" size="sm" variant="quiet">
                Ask about this size
              </ButtonLink>
            </div>
          </Notice>
          <OrderSummary lines={checkoutViews} totals={totals} shippingMethod={summaryShipping} coupon={summaryCoupon} gstRows={gstRows} taxNote={quote?.taxNote} />
        </div>
      </div>
    );
  }

  const goodsPayable =
    totals.subtotalInr !== null
      ? Math.max(0, totals.subtotalInr - totals.discountInr) + (PRICES_INCLUDE_GST ? 0 : totals.gstInr)
      : null;
  const buttonAmount = totals.totalInr ?? goodsPayable;
  const totalLabel =
    totals.totalInr === null
      ? goodsPayable !== null
        ? `${formatInr(goodsPayable)} + delivery`
        : "To be confirmed"
      : formatInr(totals.totalInr);
  const placeLabel =
    buttonAmount !== null
      ? payment === "razorpay"
        ? `Pay ${formatInr(buttonAmount)} via Razorpay`
        : `Place order · ${formatInr(buttonAmount)}`
      : payment === "razorpay"
        ? "Pay via Razorpay"
        : "Place order";

  const buyNowGallery = buyNowView ? resolveProductGallery(buyNowView.product) : [];

  return (
    <div className="pm-shell py-2xl pb-0 lg:py-3xl">
      <Breadcrumbs
        trail={
          isBuyNow && buyNowView
            ? [
                { label: "Home", href: "/" },
                { label: buyNowView.product.name, href: productPath(buyNowView.product.slug) },
                { label: "Buy Now checkout" }
              ]
            : [{ label: "Home", href: "/" }, { label: "Cart", href: "/cart" }, { label: "Checkout" }]
        }
      />

      <header className="mt-md flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-h1 font-extrabold text-ink">
            {isBuyNow ? "Buy Now checkout" : "Checkout"}
          </h1>
          {isBuyNow && cart.count > 0 && (
            <p className="text-caption text-muted">
              Only this item is billed now — your saved cart ({cart.count} {cart.count === 1 ? "item" : "items"}) stays safe.{" "}
              <Link href="/checkout" className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                Checkout full cart instead
              </Link>
            </p>
          )}
        </div>
        <p className="tabular text-caption text-muted">
          {checkoutCount} {checkoutCount === 1 ? "unit" : "units"} · {formatInr(totals.subtotalInr ?? 0)} of goods
        </p>
      </header>

      {isBuyNow && buyNowView && buyNowView.variant && (
        <div className="mt-5 flex items-center gap-4 rounded-2xl border border-line bg-surface p-3.5 sm:p-4">
          <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-subtle/60 sm:size-20">
            <ProductImage
              asset={buyNowGallery[0] ?? null}
              name={buyNowView.product.name}
              categoryId={buyNowView.product.categoryId}
              sizes="80px"
              className="size-full object-contain p-1"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="navy">Buy Now item</Badge>
              <span className="truncate text-body-sm font-semibold text-ink">{buyNowView.product.name}</span>
            </div>
            <p className="mt-1 text-caption text-muted">
              {variantLabel(buyNowView.variant)}
              {buyNowView.colour ? ` · ${buyNowView.colour}` : ""}
              {` · Qty ${buyNowView.quantity}`}
            </p>
          </div>
          <p className="shrink-0 tabular text-body-sm font-bold text-ink">
            {buyNowView.lineTotalInr !== null ? formatInr(buyNowView.lineTotalInr) : "On request"}
          </p>
        </div>
      )}

      <details className="group mt-lg rounded-2xl bg-subtle/45 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-body-sm">
          <span className="font-semibold text-ink">Order summary</span>
          <span className="flex items-center gap-2">
            <span className="tabular text-body-sm font-bold text-ink">{totalLabel}</span>
            <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" aria-hidden />
          </span>
        </summary>
        <div className="p-2 pt-0">
          <OrderSummary
            lines={checkoutViews}
            totals={totals}
            shippingMethod={summaryShipping}
            coupon={summaryCoupon}
            gstRows={gstRows}
            taxNote={quote?.taxNote}
            heading="Your order"
          >
            {isBuyNow && buyNowView ? (
              <ButtonLink href={productPath(buyNowView.product.slug)} variant="secondary" fullWidth className="rounded-full">
                Back to product
              </ButtonLink>
            ) : (
              <ButtonLink href="/cart" variant="secondary" fullWidth className="rounded-full">
                Edit the cart
              </ButtonLink>
            )}
          </OrderSummary>
        </div>
      </details>

      <div className="mt-lg grid items-start gap-8 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
        <form
          id="checkout-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void place();
          }}
          className="flex flex-col gap-6"
        >
          <section aria-labelledby="checkout-delivery" className="flex flex-col gap-4 rounded-2xl bg-subtle/40 p-5 sm:p-6">
            <h2 id="checkout-delivery" className="font-display text-h3 font-extrabold text-ink">
              1. Delivery address
            </h2>

            {useSaved && savedAddress ? (
              <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <p className="text-body-sm font-medium text-ink">{savedAddress.recipientName}</p>
                    <p className="tabular text-caption text-muted">{savedAddress.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = fieldsFromEntry(savedAddress);
                      manualOverride.current = true;
                      setFields({ ...EMPTY_FIELDS, ...next, email: accountEmail });
                      setLandmarkOpen(Boolean(next.landmark));
                      setUseSaved(false);
                      setErrors({});
                    }}
                    className="text-caption font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink"
                  >
                    Change
                  </button>
                </div>
                <p className="text-body-sm leading-relaxed text-muted">
                  {savedAddress.line1}
                  {savedAddress.landmark ? `, ${savedAddress.landmark}` : ""}
                  <br />
                  {savedAddress.city}, {savedAddress.state} {savedAddress.pincode}
                </p>
                <p className="border-t border-line pt-3 text-caption text-muted">
                  Order updates go to <span className="text-ink">{accountEmail}</span>.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-md">
                  <PhoneField
                    id={FIELD_IDS.phone}
                    label="Mobile number"
                    required
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    placeholder="9876543210"
                    value={fields.phone}
                    onChange={(event) => updateField("phone", digitsOnly(event.target.value))}
                    onBlur={() => blurField("phone")}
                    error={errors.phone}
                    hint="The delivery partner calls this number."
                  />
                  <TextField
                    id={FIELD_IDS.fullName}
                    label="Full name"
                    required
                    autoComplete="name"
                    maxLength={120}
                    value={fields.fullName}
                    onChange={(event) => updateField("fullName", event.target.value)}
                    onBlur={() => blurField("fullName")}
                    error={errors.fullName}
                    inputClassName="h-12"
                  />

                  {signedIn ? (
                    <p className="text-caption text-muted">
                      Order updates go to <span className="text-ink">{accountEmail}</span>.
                    </p>
                  ) : (
                    <TextField
                      id={FIELD_IDS.email}
                      label="Email"
                      required
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={fields.email}
                      onChange={(event) => updateField("email", event.target.value)}
                      onBlur={() => blurField("email")}
                      error={errors.email}
                      inputClassName="h-12"
                      hint="The invoice and tracking link are sent here."
                    />
                  )}

                  <div className="grid gap-md sm:grid-cols-3">
                    <TextField
                      id={FIELD_IDS.pincode}
                      label="PIN code"
                      required
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={6}
                      value={fields.pincode}
                      onChange={(event) => updateField("pincode", digitsOnly(event.target.value).slice(0, 6))}
                      onBlur={() => blurField("pincode")}
                      error={errors.pincode}
                      hint={pinHint}
                      inputClassName="h-12"
                    />
                    <TextField
                      id={FIELD_IDS.city}
                      label="City / district"
                      required
                      autoComplete="address-level2"
                      maxLength={80}
                      value={fields.city}
                      onChange={(event) => updateField("city", event.target.value)}
                      onBlur={() => blurField("city")}
                      error={errors.city}
                      inputClassName="h-12"
                    />
                    <TextField
                      id={FIELD_IDS.state}
                      label="State"
                      required
                      autoComplete="address-level1"
                      maxLength={60}
                      value={fields.state}
                      onChange={(event) => updateField("state", event.target.value)}
                      onBlur={() => blurField("state")}
                      error={errors.state}
                      inputClassName="h-12"
                    />
                  </div>

                  <TextField
                    id={FIELD_IDS.line1}
                    label="Address"
                    required
                    autoComplete="street-address"
                    maxLength={200}
                    placeholder="House / building no., street, area"
                    value={fields.line1}
                    onChange={(event) => updateField("line1", event.target.value)}
                    onBlur={() => blurField("line1")}
                    error={errors.line1}
                    inputClassName="h-12"
                  />

                  {landmarkOpen ? (
                    <div className="flex flex-col gap-1">
                      <TextField
                        id={FIELD_IDS.landmark}
                        label="Landmark"
                        optional
                        autoComplete="off"
                        maxLength={120}
                        placeholder="Nearby school, temple or junction"
                        value={fields.landmark}
                        onChange={(event) => updateField("landmark", event.target.value)}
                        inputClassName="h-12"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setLandmarkOpen(false);
                          updateField("landmark", "");
                        }}
                        className="inline-flex items-center gap-1 self-start text-caption text-muted underline decoration-line-strong underline-offset-4 hover:text-ink"
                      >
                        <X className="size-3.5" aria-hidden />
                        Remove landmark
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setLandmarkOpen(true);
                        window.requestAnimationFrame(() => document.getElementById(FIELD_IDS.landmark)?.focus());
                      }}
                      className="inline-flex items-center gap-1.5 self-start text-body-sm font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink"
                    >
                      <Plus className="size-4" aria-hidden />
                      Add landmark
                    </button>
                  )}

                  {signedIn && savedAddress && (
                    <button
                      type="button"
                      onClick={() => {
                        manualOverride.current = false;
                        setUseSaved(true);
                        clearFieldsDraft();
                      }}
                      className="self-start text-caption text-muted underline decoration-line-strong underline-offset-4 hover:text-ink"
                    >
                      Use my saved address instead
                    </button>
                  )}
                </div>

                <CheckboxField
                  id="checkout-keep-address"
                  label={signedIn ? "Save this address" : "Save my delivery details for faster checkout & account setup"}
                  hint={
                    signedIn
                      ? "Saved to your account for the next order."
                      : "Saved in this browser and automatically added to your account if you register later."
                  }
                  checked={keepAddress}
                  onChange={(event) => setKeepAddress(event.target.checked)}
                />

                {!signedIn && (
                  <p className="text-caption leading-relaxed text-muted">
                    Checking out as a guest. Your order &amp; delivery address automatically link to your account if you{" "}
                    <Link href={`/register?next=/account${fields.email.trim() ? `&email=${encodeURIComponent(fields.email.trim().toLowerCase())}` : ""}`} className="underline decoration-line-strong underline-offset-4 hover:text-ink">
                      create an account
                    </Link>{" "}
                    or{" "}
                    <Link href="/login?next=/checkout" className="underline decoration-line-strong underline-offset-4 hover:text-ink">
                      sign in
                    </Link>{" "}
                    with this email later.
                  </p>
                )}
              </>
            )}

            {allowCustomerGstin && (
              <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
                <CheckboxField
                  id="checkout-b2b-gst"
                  label="Need a B2B GST Tax Invoice? Add Business GSTIN (Optional)"
                  hint="For business buyers claiming GST Input Tax Credit (GSTR-2B). Checkout total remains unchanged."
                  checked={wantGstInvoice}
                  onChange={(event) => {
                    setWantGstInvoice(event.target.checked);
                    setGstError(null);
                  }}
                />
                {wantGstInvoice && (
                  <div className="grid gap-3 pt-1 sm:grid-cols-2">
                    <TextField
                      id="checkout-gstin"
                      label="GSTIN (15 characters)"
                      required
                      maxLength={15}
                      placeholder="24AABCU9603R1ZM"
                      value={gstin}
                      onChange={(e) => {
                        setGstin(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15));
                        setGstError(null);
                      }}
                      inputClassName="h-11 font-mono uppercase tracking-wider"
                    />
                    <TextField
                      id="checkout-business-name"
                      label="Business / Legal Name"
                      required
                      maxLength={120}
                      placeholder="e.g. Apex EduTech Pvt. Ltd."
                      value={businessName}
                      onChange={(e) => {
                        setBusinessName(e.target.value);
                        setGstError(null);
                      }}
                      inputClassName="h-11"
                    />
                    {gstError && (
                      <p role="alert" className="text-caption font-medium text-danger sm:col-span-2">
                        {gstError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          <section aria-labelledby="checkout-offers" className="flex flex-col gap-4 rounded-2xl bg-subtle/40 p-5 sm:p-6">
            <h2 id="checkout-offers" className="font-display text-h3 font-extrabold text-ink">
              2. Coupon code
            </h2>

            <div className="flex flex-col gap-2">
              <span className="text-caption font-semibold text-ink">Apply coupon code</span>
              <CouponControl
                appliedCode={checkoutCoupon}
                totals={totals}
                status={quote?.coupon ?? null}
                availableCoupons={couponFeed.coupons}
                subtotalInr={totals.subtotalInr}
                validate={async (code) => {
                  const result = await quoteCart({
                    lines: quoteLinesFrom(checkoutViews),
                    couponCode: code,
                    state: deliveryState,
                    email: quoteEmail,
                    paymentMethod: payment === "razorpay" ? "razorpay" : "cod"
                  });
                  if (result.error) return { ok: false, message: result.error.message };
                  return result.coupon?.applied
                    ? { ok: true }
                    : { ok: false, message: result.coupon?.message ?? "That code is not valid." };
                }}
                onApply={(code) => {
                  if (isBuyNow) {
                    setBuyNowCoupon(code.trim().toUpperCase());
                  } else {
                    cart.setCoupon(code);
                  }
                  toast.push(`${code} applied.`, "success");
                }}
                onClear={() => {
                  if (isBuyNow) {
                    setBuyNowCoupon(null);
                  } else {
                    cart.clearCoupon();
                  }
                  toast.push("Coupon removed.", "info");
                }}
              />
            </div>
          </section>

          <section aria-labelledby="checkout-payment" className="flex flex-col gap-4 rounded-2xl bg-subtle/40 p-5 sm:p-6">
            <h2 id="checkout-payment" className="font-display text-h3 font-extrabold text-ink">
              3. Payment
            </h2>
            <PaymentStep
              choice={payment}
              onChoose={(next) => {
                setPayment(next);
                setSubmitError(null);
              }}
              amountDue={totals.totalInr}
              onlineEnabled={onlineReady}
              onlineReason={onlineBlockedReason}
              codEnabled={codEnabled}
              codFeeInr={codFeeInr}
            />
          </section>

          {!signedIn && (
            <section className="flex flex-col gap-2" aria-label="Security verification">
              <CaptchaField onToken={setCaptchaToken} />
            </section>
          )}

          {submitError && (
            <p role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-wash px-4 py-3 text-body-sm text-danger">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {submitError}
            </p>
          )}
        </form>

        <aside className="hidden lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:block">
          <OrderSummary
            lines={checkoutViews}
            totals={totals}
            shippingMethod={summaryShipping}
            coupon={summaryCoupon}
            gstRows={gstRows}
            taxNote={quote?.taxNote}
            heading="Your order"
          >
            <Button type="submit" form="checkout-form" size="lg" fullWidth loading={placing} disabled={placing} className="rounded-full">
              {placing ? (payment === "razorpay" ? "Opening Razorpay…" : "Placing the order…") : placeLabel}
            </Button>
            {payment === "razorpay" && onlineReady && (
              <p className="flex items-center justify-center gap-1.5 text-caption font-medium text-ink">
                <ShieldCheck className="size-3.5 shrink-0 text-ink" aria-hidden />
                Secure payment via Razorpay
              </p>
            )}
            <TermsNote />
            {isBuyNow && buyNowView ? (
              <ButtonLink href={productPath(buyNowView.product.slug)} variant="secondary" fullWidth className="rounded-full">
                Back to product
              </ButtonLink>
            ) : (
              <ButtonLink href="/cart" variant="secondary" fullWidth className="rounded-full">
                Edit the cart
              </ButtonLink>
            )}
          </OrderSummary>
        </aside>
      </div>

      <div className="sticky bottom-0 z-20 -mx-md mt-xl border-t border-[var(--pm-paper-border)]/40 bg-surface/95 px-md pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:-mx-lg sm:px-lg lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-caption text-muted">Total</span>
            <span className="tabular text-h4 font-bold text-ink">{totalLabel}</span>
          </div>
          <Button type="submit" form="checkout-form" size="lg" loading={placing} disabled={placing} className="min-w-40 rounded-full">
            {placing ? (payment === "razorpay" ? "Opening…" : "Placing…") : placeLabel}
          </Button>
        </div>
        {payment === "razorpay" && onlineReady && (
          <p className="mt-1.5 flex items-center gap-1.5 text-[0.75rem] font-medium text-ink">
            <ShieldCheck className="size-3.5 shrink-0 text-ink" aria-hidden />
            Secure payment via Razorpay
          </p>
        )}
        <p className="mt-1 text-[0.6875rem] leading-snug text-muted">
          By placing this order you agree to our{" "}
          <Link href="/policies/terms" className="underline underline-offset-2 hover:text-ink">Terms</Link> and{" "}
          <Link href="/policies/privacy" className="underline underline-offset-2 hover:text-ink">Privacy Policy</Link>.
        </p>
      </div>

      {!PRICES_ARE_LIVE && !PRICES_INCLUDE_GST && <p className="hidden pb-2xl pt-md text-caption text-muted lg:block">{DEMO_PRICING_LABEL}.</p>}
    </div>
  );
}

function TermsNote() {
  return (
    <p className="text-caption leading-relaxed text-muted">
      By placing this order you agree to our{" "}
      <Link href="/policies/terms" className="underline decoration-line-strong underline-offset-4 hover:text-ink">
        Terms
      </Link>{" "}
      and{" "}
      <Link href="/policies/privacy" className="underline decoration-line-strong underline-offset-4 hover:text-ink">
        Privacy Policy
      </Link>
      . Billing uses the same address.
    </p>
  );
}

function OpeningPaymentPanel({ order }: { order: { reference: string; id: string } }) {
  return (
    <div className="pm-shell py-3xl" role="status" aria-live="polite">
      <div className="mx-auto flex max-w-reading flex-col items-start gap-4">
        <Badge tone="warning">Payment pending</Badge>
        <h1 className="font-display text-h2 font-extrabold text-ink">Opening secure payment</h1>
        <p className="text-body-sm text-muted">
          Order {order.reference} is saved. Razorpay&apos;s window should open on top of this page; the order stays
          payment pending until the server verifies the captured amount.
        </p>
        <p className="text-caption leading-relaxed text-muted">
          If the window was blocked or closed, nothing has been charged. No card or UPI details are entered on this page.
        </p>
        <ButtonLink href={orderDetailHref(order.id)} variant="secondary">
          Open order {order.reference}
        </ButtonLink>
      </div>
    </div>
  );
}

function PlacedPanel({ reference, signedIn, email }: { reference: string; signedIn: boolean; email?: string }) {
  const registerHref = email
    ? `/register?next=/account/orders&email=${encodeURIComponent(email)}`
    : "/register?next=/account/orders";
  return (
    <div className="pm-shell py-3xl" role="status" aria-live="polite">
      <div className="mx-auto flex max-w-reading flex-col items-start gap-4">
        <Badge tone="navy">Recorded</Badge>
        <h1 className="font-display text-h2 font-extrabold text-ink">Order {reference} is in</h1>
        <p className="text-body-sm text-muted">
          {signedIn
            ? "The order is saved to your account. Taking you to the confirmation now."
            : isSupabaseConfigured
              ? "Your order is confirmed with Plusmark. Taking you to your confirmation now."
              : "The order is recorded on this browser. Taking you to the confirmation now."}
        </p>
        {!signedIn && (
          <p className="text-caption leading-relaxed text-muted">
            Create an account to keep this order, saved address, and future orders across any device.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/order-confirmation?ref=${encodeURIComponent(reference)}`}>Open the confirmation</ButtonLink>
          {!signedIn && (
            <ButtonLink href={registerHref} variant="secondary">
              Create an account
            </ButtonLink>
          )}
        </div>
      </div>
    </div>
  );
}

function CheckoutSkeleton() {
  return (
    <div className="pm-shell py-2xl lg:py-3xl" role="status" aria-live="polite">
      <span className="sr-only">Loading checkout</span>
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-md h-12 w-72" />
      <div className="mt-2xl grid items-start gap-xl lg:grid-cols-[minmax(0,1fr)_21rem]">
        <Skeleton className="h-[28rem] w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    </div>
  );
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

function hasAddressLines(fields: CheckoutFields): boolean {
  return Boolean(fields.line1.trim() || fields.pincode.trim() || fields.city.trim() || fields.state.trim());
}

function matchesSavedAddress(fields: CheckoutFields, entry: AddressBookEntry): boolean {
  return (
    fields.pincode.trim() === entry.pincode.trim() &&
    fields.line1.trim().toLowerCase() === entry.line1.trim().toLowerCase() &&
    fields.city.trim().toLowerCase() === entry.city.trim().toLowerCase() &&
    fields.state.trim().toLowerCase() === entry.state.trim().toLowerCase()
  );
}

function fieldsFromEntry(entry: AddressBookEntry): CheckoutFields {
  return {
    fullName: entry.recipientName,
    phone: digitsOnly(entry.phone).slice(-10),
    email: "",
    pincode: entry.pincode,
    line1: entry.line1,
    landmark: entry.landmark ?? "",
    city: entry.city,
    state: entry.state
  };
}

function readFieldsDraft(): CheckoutFields | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(FORM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CheckoutFields> | null;
    if (!parsed) return null;
    return {
      fullName: typeof parsed.fullName === "string" ? parsed.fullName : "",
      phone: typeof parsed.phone === "string" ? parsed.phone : "",
      email: typeof parsed.email === "string" ? parsed.email : "",
      pincode: typeof parsed.pincode === "string" ? parsed.pincode : "",
      line1: typeof parsed.line1 === "string" ? parsed.line1 : "",
      landmark: typeof parsed.landmark === "string" ? parsed.landmark : "",
      city: typeof parsed.city === "string" ? parsed.city : "",
      state: typeof parsed.state === "string" ? parsed.state : ""
    };
  } catch {
    return null;
  }
}

function writeFieldsDraft(fields: CheckoutFields): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(FORM_STORAGE_KEY, JSON.stringify(fields));
  } catch {
    /* Storage can be full or disabled; the form still works without the draft. */
  }
}

function clearFieldsDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(FORM_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
