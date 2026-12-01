export function getDiscountPercent(regularPrice, discountPrice, enabled = true) {
  const regular = Number(regularPrice);
  const discounted = Number(discountPrice);
  if (!enabled || !Number.isFinite(regular) || !Number.isFinite(discounted) || regular <= 0 || discounted <= 0 || discounted >= regular) {
    return 0;
  }
  return Math.max(1, Math.round(((regular - discounted) / regular) * 100));
}

/** Applies a product's entered discount proportionally to a variant price override. */
export function getDiscountedPrice(product, regularPrice) {
  const regular = Number(regularPrice);
  const base = Number(product?.price);
  const discount = Number(product?.discountPrice ?? product?.discount_price);
  const enabled = product?.discountEnabled ?? product?.discount_enabled;

  if (
    enabled !== true ||
    !Number.isFinite(regular) ||
    !Number.isFinite(base) ||
    !Number.isFinite(discount) ||
    regular <= 0 ||
    base <= 0 ||
    discount <= 0 ||
    discount >= base
  ) {
    return regularPrice;
  }

  return Math.round((regular * discount) / base);
}
