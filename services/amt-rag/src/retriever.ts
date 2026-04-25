import { getProducts, type Product } from "./mock-data.js";

export { Product };

export function searchProducts(
  query: string,
  brandId: string,
  topK = 5
): Product[] {
  const words = query.toLowerCase().split(/\s+/);
  const brandProducts = getProducts().filter((p) => p.brandId === brandId);
  const scored = brandProducts.map((p) => {
    const text =
      `${p.name} ${p.description} ${p.category}`.toLowerCase();
    const matches = words.filter((w) => text.includes(w)).length;
    return { product: p, score: matches };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((s) => s.product);
}

export function getPrice(
  productId: string,
  brandId: string
): { price: number; currency: string } | null {
  const product = getProducts().find(
    (p) => p.id === productId && p.brandId === brandId
  );
  return product ? { price: product.price, currency: product.currency } : null;
}

export function checkStock(
  productId: string,
  brandId: string
): { inStock: boolean; count: number } | null {
  const product = getProducts().find(
    (p) => p.id === productId && p.brandId === brandId
  );
  return product
    ? { inStock: product.inStock, count: product.stockCount }
    : null;
}

export function checkDelivery(
  productId: string,
  region: string,
  brandId: string
): { available: boolean; days: number } | null {
  const product = getProducts().find(
    (p) => p.id === productId && p.brandId === brandId
  );
  if (!product) return null;
  const available = product.deliveryRegions.includes(region.toLowerCase());
  return { available, days: available ? product.deliveryDays : -1 };
}
