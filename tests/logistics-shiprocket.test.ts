import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveCheckoutPaymentChoice } from "../src/components/checkout/cart-support";
import {
  DEFAULT_LOGISTICS_SETTINGS,
  estimateParcelForItems,
  estimateSingleItemParcelDefaults,
  normalizeLogisticsSettings,
  selectCourierQuoteWithReason,
  type ServiceabilityQuote
} from "../src/lib/logistics/types";
import {
  bookWithProvider,
  cancelWithProvider,
  fetchProviderRates,
  fetchShiprocketDocumentUrl,
  shiprocketPostcodeLookup,
  shouldBookRealProviderShipment,
  shouldUseRealProviderApi,
  testProviderConnection,
  trackWithProvider,
  type ProviderConfigRecord
} from "../src/lib/server/logistics/providers";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Global COD Disable & Prepaid-Only Enforcement", () => {
  it("forces razorpay whenever COD is disabled even if cod is preferred", () => {
    expect(resolveCheckoutPaymentChoice("cod", false, true)).toBe("razorpay");
    expect(resolveCheckoutPaymentChoice("razorpay", false, true)).toBe("razorpay");
  });

  it("permits cod or razorpay when COD is enabled", () => {
    expect(resolveCheckoutPaymentChoice("cod", true, true)).toBe("cod");
    expect(resolveCheckoutPaymentChoice("razorpay", true, true)).toBe("razorpay");
    expect(resolveCheckoutPaymentChoice("razorpay", true, false)).toBe("cod");
  });
});

describe("Variant Shipping Weight & Package Box Dimensions", () => {
  it("uses explicit database weight and L x B x H dimensions first", () => {
    const parcel = estimateParcelForItems(
      [
        {
          quantity: 2,
          variant_label: "3 x 4 ft",
          weight_g: 4200,
          length_cm: 128,
          breadth_cm: 96,
          height_cm: 7
        }
      ],
      DEFAULT_LOGISTICS_SETTINGS
    );
    expect(parcel.weightGrams).toBe(8400);
    expect(parcel.lengthCm).toBe(128);
    expect(parcel.breadthCm).toBe(96);
    expect(parcel.heightCm).toBe(14);
  });

  it("falls back to calculated board defaults when DB dimensions are empty", () => {
    const est = estimateSingleItemParcelDefaults("2 x 3 ft");
    expect(est.length_cm).toBe(96);
    expect(est.breadth_cm).toBe(66);
    expect(est.weight_g).toBeGreaterThan(2500);
  });
});

describe("Courier Selection Strategy Engine", () => {
  const quotes: ServiceabilityQuote[] = [
    {
      provider: "shiprocket",
      providerName: "Shiprocket",
      mode: "sandbox",
      courierCode: "101",
      courierName: "Shiprocket · Delhivery Surface",
      serviceName: "Surface",
      rateInr: 185,
      codAvailable: true,
      prepaidAvailable: true,
      estimatedDays: 4,
      etd: "2026-12-20",
      rating: 4.4,
      recommended: true
    },
    {
      provider: "shiprocket",
      providerName: "Shiprocket",
      mode: "sandbox",
      courierCode: "102",
      courierName: "Shiprocket · Xpressbees Surface",
      serviceName: "Surface",
      rateInr: 152,
      codAvailable: true,
      prepaidAvailable: true,
      estimatedDays: 5,
      etd: "2026-12-21",
      rating: 4.1
    },
    {
      provider: "shiprocket",
      providerName: "Shiprocket",
      mode: "sandbox",
      courierCode: "103",
      courierName: "Shiprocket · Blue Dart Air",
      serviceName: "Air Express",
      rateInr: 320,
      codAvailable: true,
      prepaidAvailable: true,
      estimatedDays: 2,
      etd: "2026-12-18",
      rating: 4.9
    }
  ];

  const baseProviders = [{ id: "shiprocket" }];

  it("picks cheapest, fastest, best_rated, recommended, and preferred_courier accurately", () => {
    const cheap = selectCourierQuoteWithReason(
      quotes,
      normalizeLogisticsSettings({ autoCourierRule: "cheapest" }),
      baseProviders
    );
    expect(cheap.selected?.courierCode).toBe("102");

    const fast = selectCourierQuoteWithReason(
      quotes,
      normalizeLogisticsSettings({ autoCourierRule: "fastest" }),
      baseProviders
    );
    expect(fast.selected?.courierCode).toBe("103");

    const rated = selectCourierQuoteWithReason(
      quotes,
      normalizeLogisticsSettings({ autoCourierRule: "best_rated" }),
      baseProviders
    );
    expect(rated.selected?.courierCode).toBe("103");

    const rec = selectCourierQuoteWithReason(
      quotes,
      normalizeLogisticsSettings({ autoCourierRule: "recommended" }),
      baseProviders
    );
    expect(rec.selected?.courierCode).toBe("101");

    const pref = selectCourierQuoteWithReason(
      quotes,
      normalizeLogisticsSettings({
        autoCourierRule: "preferred_courier",
        preferredCourierNames: "Blue Dart, Delhivery"
      }),
      baseProviders
    );
    expect(pref.selected?.courierCode).toBe("103");
    expect(pref.matchedPreference).toBe("blue dart");
  });
});

describe("Shiprocket Full API Lifecycle (Sandbox Keys vs Offline Mock)", () => {
  it("uses offline mock simulator when no API credentials exist in sandbox", async () => {
    const emptyCfg: ProviderConfigRecord = {
      id: "shiprocket",
      adapterType: "shiprocket",
      name: "Shiprocket",
      enabled: true,
      mode: "sandbox",
      priority: 1,
      credentials: {},
      webhook_secret: null
    };
    expect(shouldUseRealProviderApi(emptyCfg)).toBe(false);
    const rates = await fetchProviderRates(
      emptyCfg,
      {
        pickupPincode: "382405",
        deliveryPincode: "400001",
        parcel: { weightGrams: 4000, lengthCm: 96, breadthCm: 66, heightCm: 8 },
        isCod: false,
        declaredValueInr: 2500
      },
      DEFAULT_LOGISTICS_SETTINGS
    );
    expect(rates.length).toBeGreaterThan(0);
    expect(rates[0].mode).toBe("sandbox");
  });

  it("executes full real Shiprocket API flow in sandbox test mode when API keys are set", async () => {
    const calls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      calls.push(url);
      if (url.endsWith("/auth/login")) {
        return new Response(JSON.stringify({ token: "sr-test-jwt-123" }), { status: 200 });
      }
      if (url.endsWith("/settings/company/pickup")) {
        return new Response(
          JSON.stringify({
            data: {
              shipping_address: [
                {
                  id: 99,
                  pickup_location: "NarolWarehouse",
                  pin_code: "382405",
                  city: "Ahmedabad",
                  state: "Gujarat",
                  address: "Narol Industrial Estate",
                  phone: "9898000000"
                }
              ]
            }
          }),
          { status: 200 }
        );
      }
      if (url.includes("/open/postcode/details")) {
        return new Response(
          JSON.stringify({ postcode_details: { city: "Mumbai", state: "Maharashtra", postcode: "400001" } }),
          { status: 200 }
        );
      }
      if (url.includes("/courier/serviceability/")) {
        return new Response(
          JSON.stringify({
            data: {
              recommended_courier_company_id: 51,
              available_courier_companies: [
                {
                  courier_company_id: 51,
                  courier_name: "Delhivery Surface",
                  rate: 194.5,
                  freight_charge: 170,
                  cod_charges: 0,
                  rto_charges: 150,
                  cod: 0,
                  estimated_delivery_days: "4",
                  etd: "2026-12-20",
                  rating: 4.6,
                  is_surface: true
                }
              ]
            }
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/orders/create/adhoc")) {
        return new Response(JSON.stringify({ order_id: 888001, shipment_id: 777001 }), { status: 200 });
      }
      if (url.endsWith("/courier/assign/awb")) {
        return new Response(
          JSON.stringify({
            awb_assign_status: 1,
            response: {
              data: {
                awb_code: "190488812345",
                courier_name: "Delhivery Surface",
                freight_charges: 194.5
              }
            }
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/courier/generate/pickup")) {
        return new Response(JSON.stringify({ response: { pickup_token_number: "PK-9921" } }), { status: 200 });
      }
      if (url.endsWith("/courier/generate/label")) {
        return new Response(JSON.stringify({ label_url: "https://shiprocket.co/labels/777001.pdf" }), { status: 200 });
      }
      if (url.endsWith("/orders/print/invoice")) {
        return new Response(JSON.stringify({ is_invoice_created: true, invoice_url: "https://shiprocket.co/invoices/888001.pdf" }), {
          status: 200
        });
      }
      if (url.endsWith("/manifests/generate")) {
        return new Response(JSON.stringify({ manifest_url: "https://shiprocket.co/manifests/777001.pdf" }), {
          status: 200
        });
      }
      if (url.includes("/courier/track/awb/")) {
        return new Response(
          JSON.stringify({
            tracking_data: {
              etd: "2026-12-20",
              shipment_track: [{ current_status: "IN TRANSIT", destination: "Mumbai" }],
              shipment_track_activities: [
                { date: "2026-12-14T10:00:00Z", status: "IT", activity: "Reached Mumbai Hub", location: "Mumbai" }
              ]
            }
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/orders/cancel/shipment/awbs")) {
        return new Response(JSON.stringify({ message: "Bulk shipment cancelled" }), { status: 200 });
      }
      return new Response("Not mocked: " + url, { status: 500 });
    });

    const srCfg: ProviderConfigRecord = {
      id: "shiprocket",
      adapterType: "shiprocket",
      name: "Shiprocket",
      enabled: true,
      mode: "sandbox",
      priority: 1,
      credentials: {
        email: "sandbox-api@plusmark.in",
        password: "test-password",
        pickupLocation: "NarolWarehouse"
      },
      webhook_secret: null
    };

    expect(shouldUseRealProviderApi(srCfg)).toBe(true);
    expect(shouldBookRealProviderShipment(srCfg)).toBe(false);

    const conn = await testProviderConnection(srCfg);
    expect(conn.ok).toBe(true);
    expect(conn.pickupLocations?.[0]?.pickupLocation).toBe("NarolWarehouse");

    const pc = await shiprocketPostcodeLookup(srCfg.credentials, "400001");
    expect(pc).toEqual({ city: "Mumbai", state: "Maharashtra" });

    const quotes = await fetchProviderRates(
      srCfg,
      {
        pickupPincode: "382405",
        deliveryPincode: "400001",
        parcel: { weightGrams: 4000, lengthCm: 96, breadthCm: 66, heightCm: 8 },
        isCod: false,
        declaredValueInr: 2500
      },
      DEFAULT_LOGISTICS_SETTINGS
    );
    expect(quotes).toHaveLength(1);
    expect(quotes[0].rateInr).toBe(194.5);
    expect(quotes[0].recommended).toBe(true);
    expect(quotes[0].codAvailable).toBe(false);

    // Safe Sandbox Simulator check: when allowRealBookingInSandbox is unset, booking must NOT hit /orders/create/adhoc
    const simBooked = await bookWithProvider(
      srCfg,
      {
        orderId: "ord-uuid-sim",
        orderNumber: "PM-2612-1000",
        placedAt: "2026-12-14T08:00:00Z",
        paymentMethod: "razorpay",
        totalInr: 2500,
        customerEmail: "buyer@example.com",
        shippingAddress: {
          recipientName: "Ramesh Patel",
          phone: "9876543210",
          line1: "12 MG Road",
          city: "Mumbai",
          state: "Maharashtra",
          pincode: "400001"
        },
        items: [{ name: "Metallic Premium White Board", sku: "PM-MP-WHI-2X3", quantity: 1, unitPriceInr: 2500 }],
        parcel: { weightGrams: 4000, lengthCm: 96, breadthCm: 66, heightCm: 8 },
        courierCode: "51",
        serviceName: "Surface",
        schedulePickup: true
      },
      DEFAULT_LOGISTICS_SETTINGS
    );
    expect(simBooked.raw.sandbox).toBe(true);
    expect(calls.some((c) => c.endsWith("/orders/create/adhoc"))).toBe(false);

    const srLiveBookCfg: ProviderConfigRecord = {
      ...srCfg,
      mode: "live"
    };
    expect(shouldBookRealProviderShipment(srLiveBookCfg)).toBe(true);

    const booked = await bookWithProvider(
      srLiveBookCfg,
      {
        orderId: "ord-uuid-1",
        orderNumber: "PM-2612-1001",
        placedAt: "2026-12-14T08:00:00Z",
        paymentMethod: "razorpay",
        totalInr: 2500,
        customerEmail: "buyer@example.com",
        shippingAddress: {
          recipientName: "Ramesh Patel",
          phone: "9876543210",
          line1: "12 MG Road",
          city: "Mumbai",
          state: "Maharashtra",
          pincode: "400001"
        },
        items: [{ name: "Metallic Premium White Board", sku: "PM-MP-WHI-2X3", quantity: 1, unitPriceInr: 2500 }],
        parcel: { weightGrams: 4000, lengthCm: 96, breadthCm: 66, heightCm: 8 },
        courierCode: "51",
        serviceName: "Surface",
        schedulePickup: true
      },
      DEFAULT_LOGISTICS_SETTINGS
    );
    expect(booked.awb).toBe("190488812345");
    expect(booked.labelUrl).toBe("https://shiprocket.co/labels/777001.pdf");
    expect(booked.invoiceUrl).toBe("https://shiprocket.co/invoices/888001.pdf");
    expect((booked.raw as { invoice_url?: string }).invoice_url).toBe("https://shiprocket.co/invoices/888001.pdf");
    expect(booked.manifestUrl).toBe("https://shiprocket.co/manifests/777001.pdf");
    expect(booked.pickupToken).toBe("PK-9921");

    expect(
      await fetchShiprocketDocumentUrl(srLiveBookCfg, {
        docType: "invoice",
        providerOrderId: booked.providerOrderId
      })
    ).toBe("https://shiprocket.co/invoices/888001.pdf");
    expect(
      await fetchShiprocketDocumentUrl(srCfg, {
        docType: "invoice",
        providerOrderId: booked.providerOrderId
      })
    ).toBeNull();

    const track = await trackWithProvider(srLiveBookCfg, booked.awb);
    expect(track.status).toBe("in_transit");
    expect(track.location).toBe("Mumbai");

    await cancelWithProvider(srLiveBookCfg, booked.awb, booked.providerShipmentId, {
      action: "cancel",
      providerOrderId: booked.providerOrderId
    });
    expect(calls.some((c) => c.endsWith("/orders/cancel/shipment/awbs"))).toBe(true);
  });

  it("resolves matching Shiprocket pickup location by warehouse pincode when pickupLocation is omitted", async () => {
    const seenPayloads: Record<string, unknown>[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (inputUrl, init) => {
      const url = typeof inputUrl === "string" ? inputUrl : inputUrl.toString();
      if (url.endsWith("/auth/login")) {
        return new Response(JSON.stringify({ token: "sr_jwt_pickup_check" }), { status: 200 });
      }
      if (url.endsWith("/settings/company/pickup")) {
        return new Response(
          JSON.stringify({
            data: {
              shipping_address: [
                { id: 1, pickup_location: "work", pin_code: "382418", status: 2 },
                { id: 2, pickup_location: "warehouse", pin_code: "382405", status: 2 }
              ]
            }
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/orders/create/adhoc")) {
        seenPayloads.push(JSON.parse(String(init?.body ?? "{}")));
        return new Response(JSON.stringify({ order_id: 991, shipment_id: 881 }), { status: 200 });
      }
      if (url.endsWith("/courier/assign/awb")) {
        return new Response(JSON.stringify({ response: { data: { awb_code: "AWB991", courier_name: "Xpressbees" } } }), {
          status: 200
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const srNoPickup: ProviderConfigRecord = {
      id: "shiprocket",
      adapterType: "shiprocket",
      name: "Shiprocket",
      enabled: true,
      mode: "live",
      priority: 1,
      credentials: { email: "auto-pickup@plusmark.in", password: "pw" },
      webhook_secret: null
    };

    const booked = await bookWithProvider(
      srNoPickup,
      {
        orderId: "ord-uuid-2",
        orderNumber: "PM-2612-1002",
        placedAt: "2026-12-14T08:00:00Z",
        paymentMethod: "razorpay",
        totalInr: 2500,
        customerEmail: "buyer@example.com",
        shippingAddress: {
          recipientName: "Ramesh Patel",
          phone: "9876543210",
          line1: "12 MG Road",
          city: "Mumbai",
          state: "Maharashtra",
          pincode: "400001"
        },
        items: [{ name: "Board", sku: "SKU1", quantity: 1, unitPriceInr: 2500 }],
        parcel: { weightGrams: 4000, lengthCm: 96, breadthCm: 66, heightCm: 8 },
        schedulePickup: false
      },
      DEFAULT_LOGISTICS_SETTINGS
    );
    expect(booked.awb).toBe("AWB991");
    expect(seenPayloads[0]?.pickup_location).toBe("warehouse");
  });
});
