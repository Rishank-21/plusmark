import { describe, it, expect, beforeEach, vi } from "vitest";
import { products } from "@/lib/catalog";
import { BUY_NOW_STORAGE_KEY, clearBuyNowItem, readBuyNowItem, resolveBuyNowView, setBuyNowItem } from "@/lib/buy-now";

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear()
  };
}

describe("Isolated Buy Now checkout store", () => {
  const sessionStorage = createMemoryStorage();
  const localStorage = createMemoryStorage();

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.stubGlobal("window", { sessionStorage, localStorage });
  });

  it("stores only the selected Buy Now item in sessionStorage without touching cart localStorage", () => {
    const product = products.find((p) =>
      p.variants.some((v) => v.available && v.priceInr !== null && v.priceMode !== "on_request")
    );
    expect(product).toBeDefined();
    const variant = product!.variants.find((v) => v.available && v.priceInr !== null && v.priceMode !== "on_request")!;

    localStorage.setItem("plusmark.cart.v1", JSON.stringify({ lines: [{ id: "existing-cart-line", quantity: 3 }] }));

    const result = setBuyNowItem({ productId: product!.slug, variantId: variant.id, colour: "Green", quantity: 2 });
    expect(result.ok).toBe(true);
    expect(sessionStorage.getItem(BUY_NOW_STORAGE_KEY)).toBeTruthy();

    // Persistent cart remains completely untouched
    expect(JSON.parse(localStorage.getItem("plusmark.cart.v1")!).lines).toHaveLength(1);

    const read = readBuyNowItem();
    expect(read?.productId).toBe(product!.slug);
    expect(read?.variantId).toBe(variant.id);
    expect(read?.colour).toBe("Green");
    expect(read?.quantity).toBe(Math.max(product!.minimumOrderQuantity, 2));

    const view = resolveBuyNowView(read);
    expect(view?.product.slug).toBe(product!.slug);
    expect(view?.lineTotalInr).toBe(variant.priceInr! * read!.quantity);
    expect(view?.problem).toBeNull();

    clearBuyNowItem();
    expect(readBuyNowItem()).toBeNull();
    // Persistent cart still intact after clearing Buy Now
    expect(JSON.parse(localStorage.getItem("plusmark.cart.v1")!).lines).toHaveLength(1);
  });

  it("rejects unpriced/on-request variants and unknown products", () => {
    expect(setBuyNowItem({ productId: "non-existent-board", variantId: "x" }).ok).toBe(false);

    const unpricedProduct = products.find((p) =>
      p.variants.some((v) => v.priceInr === null || v.priceMode === "on_request")
    );
    if (unpricedProduct) {
      const v = unpricedProduct.variants.find((item) => item.priceInr === null || item.priceMode === "on_request")!;
      expect(setBuyNowItem({ productId: unpricedProduct.slug, variantId: v.id }).ok).toBe(false);
    }
  });
});
