import { createClient } from './supabase/server';
import { logServerError } from './server-error';
import { getDiscountPercent, getDiscountedPrice } from './discounts';

/**
 * STOREFRONT DATA LAYER
 * ----------------------
 * Every function here queries `public_products` — a Postgres VIEW (see
 * supabase/schema.sql) that physically does not contain supplier_title,
 * supplier_url, supplier_price_*, landed_cost, expected_profit, or
 * profit_margin. That split is enforced by the database itself.
 *
 * Variants and size guides now come from the relational tables
 * (product_variants, size_guides, variant_size_guides — see
 * supabase/migration_003_variant_size_guides.sql), NOT from the legacy
 * products.variants / products.size_guide JSONB columns. Those columns
 * still exist and are still kept in sync on save (see
 * lib/admin/products.js) as a safety net, but nothing here reads them
 * anymore — the relational tables are the source of truth for reads.
 *
 * Admin-only reads/writes (the dashboard) live in lib/admin/products.js and
 * query the real `products` table using an authenticated session.
 */

function mapRow(row, extra = {}) {
  return {
    id: row.slug,
    name: row.name,
    category: row.category,
    collection: row.collection,
    tags: row.tags ?? [],
    image: row.image,
    gallery: row.gallery ?? [],
    description: row.description,
    longDescription: row.long_description,
    price: row.price,
    discountEnabled: row.discount_enabled === true && Number(row.discount_price) > 0 && Number(row.discount_price) < Number(row.price),
    discountPrice: row.discount_price,
    discountPercent: getDiscountPercent(row.price, row.discount_price, row.discount_enabled),
    isFeatured: row.is_featured,
    isNewArrival: row.is_new_arrival,
    // Color names only — cheap, used for search/filtering on list views.
    colors: extra.colors ?? [],
    // { min, max } across this product's variants (falling back to
    // products.price for any variant with no price override) — lets
    // ProductCard show a plain price when every variant matches, or a
    // "From ₦X" treatment when variant prices actually differ. Only
    // populated by getProducts (list views) since that's the only place
    // ProductCard reads it.
    priceRange: extra.priceRange ?? null,
    // Full variant objects (color, sizes, images, linked size guides).
    // Only populated by getProductById — list views (getProducts) leave
    // this empty since ProductCard never reads per-variant detail, and
    // fetching full variant+guide joins for every product on a grid page
    // would be wasted work.
    variants: extra.variants ?? [],
  };
}

/**
 * Attaches lightweight color-name lists and a min/max variant price range
 * to a batch of products, in one extra query — used by list views (shop
 * grid, search) that need colors + "From ₦X" pricing but never show
 * per-variant images or size guides.
 */
async function attachColorsAndPriceRange(supabase, rows) {
  const productIds = rows.map((r) => r.id);
  if (!productIds.length) return { colorsByProduct: {}, priceRangeByProduct: {} };

  const { data, error } = await supabase
    .from('product_variants')
    .select('product_id, color, price')
    .in('product_id', productIds)
    .eq('is_active', true);

  if (error) {
    logServerError('products.attach_colors_and_prices', error);
    return { colorsByProduct: {}, priceRangeByProduct: {} };
  }

  const baseProductById = Object.fromEntries(rows.map((r) => [r.id, r]));
  const colorsByProduct = {};
  const pricesByProduct = {};

  for (const v of data) {
    (colorsByProduct[v.product_id] ??= []).push(v.color);
    const product = baseProductById[v.product_id];
    const regularPrice = v.price ?? product.price;
    const discountedPrice = getDiscountedPrice({
      price: product.price,
      discountPrice: product.discount_price,
      discountEnabled: product.discount_enabled,
    }, regularPrice);
    (pricesByProduct[v.product_id] ??= []).push({ regular: regularPrice, discounted: discountedPrice });
  }

  const priceRangeByProduct = {};
  for (const [productId, prices] of Object.entries(pricesByProduct)) {
    priceRangeByProduct[productId] = {
      min: Math.min(...prices.map((price) => price.discounted)),
      max: Math.max(...prices.map((price) => price.discounted)),
      regularMin: Math.min(...prices.map((price) => price.regular)),
      regularMax: Math.max(...prices.map((price) => price.regular)),
    };
  }

  return { colorsByProduct, priceRangeByProduct };
}

/** Returns every published product (lightweight — colors + price range, no per-variant images/size guides). */
export async function getProducts() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('public_products')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    logServerError('products.get_products', error);
    return [];
  }

  const { colorsByProduct, priceRangeByProduct } = await attachColorsAndPriceRange(supabase, data);
  return data.map((row) =>
    mapRow(row, { colors: colorsByProduct[row.id] || [], priceRange: priceRangeByProduct[row.id] || null })
  );
}

/**
 * Returns a single published product by its slug, with full variant detail:
 * each variant's own images (falls back to the product gallery in the UI
 * when empty — see ProductDetailClient) and the size guide(s) linked to
 * that specific variant only.
 */
export async function getProductById(slug) {
  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from('public_products')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();

  if (error) {
    logServerError('products.get_product', error);
    return null;
  }
  if (!row) return null;

  const { data: variantRows, error: variantError } = await supabase
    .from('product_variants')
    .select('id, color, sizes, images, position, out_of_stock_sizes, price')
    .eq('product_id', row.id)
    .eq('is_active', true)
    .order('position', { ascending: true });

  if (variantError) {
    logServerError('products.get_product_variants', variantError);
  }

  const variantIds = (variantRows || []).map((v) => v.id);

  let linkRows = [];
  if (variantIds.length) {
    const { data, error: linkError } = await supabase
      .from('variant_size_guides')
      .select('variant_id, position, size_guides(id, name, unit, fields, rows)')
      .in('variant_id', variantIds)
      .order('position', { ascending: true });

    if (linkError) {
      logServerError('products.get_size_guide_links', linkError);
    } else {
      linkRows = data || [];
    }
  }

  const guidesByVariant = {};
  for (const link of linkRows) {
    if (!link.size_guides) continue;
    (guidesByVariant[link.variant_id] ??= []).push({
      id: link.size_guides.id,
      name: link.size_guides.name,
      unit: link.size_guides.unit,
      fields: link.size_guides.fields,
      rows: link.size_guides.rows,
    });
  }

  const variants = (variantRows || []).map((v) => ({
    id: v.id,
    color: v.color,
    sizes: v.sizes ?? [],
    outOfStockSizes: v.out_of_stock_sizes ?? [],
    images: v.images ?? [],
    // Authoritative per-variant price, falling back to the product's
    // base price when this variant has no override — resolved once,
    // here, so every consumer (ProductDetailClient, cart, checkout) just
    // reads `.price` and always gets the right number without needing
    // to know the fallback rule itself.
    price: v.price ?? row.price,
    salePrice: getDiscountedPrice({
      price: row.price,
      discountPrice: row.discount_price,
      discountEnabled: row.discount_enabled,
    }, v.price ?? row.price),
    sizeGuides: guidesByVariant[v.id] || [],
  }));

  return mapRow(row, { variants, colors: variants.map((v) => v.color) });
}

/** Products flagged as "new arrival" in the admin dashboard. */
export async function getNewArrivals() {
  const products = await getProducts();
  return products.filter((p) => p.isNewArrival);
}

/** Products flagged as "featured" in the admin dashboard. */
export async function getFeatured() {
  const products = await getProducts();
  return products.filter((p) => p.isFeatured);
}

/** Products under a given collection (Men / Women / Accessories). */
export async function getByCollection(collection) {
  const products = await getProducts();
  return products.filter((p) => p.collection === collection);
}

/** Products under a given category (Denim, Jackets, Shoes, etc.). */
export async function getByCategory(category) {
  const products = await getProducts();
  return products.filter((p) => p.category === category);
}

/**
 * Searches products by name, description, category, collection, colors,
 * and tags — case-insensitive substring match across all of them.
 */
export async function searchProducts(query) {
  if (!query?.trim()) return [];
  const q = query.trim().toLowerCase();
  const products = await getProducts();

  return products.filter((p) => {
    const haystack = [p.name, p.description, p.longDescription, p.category, p.collection, ...p.colors, ...(p.tags ?? [])]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}
