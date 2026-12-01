-- Optional product-level sale pricing. Existing products remain unchanged.
alter table products
  add column if not exists discount_enabled boolean not null default false,
  add column if not exists discount_price numeric;

create or replace view public_products as
select
  id, slug, name, description, long_description, collection, category, tags,
  variants, size_guide, image, gallery, is_featured, is_new_arrival, price,
  authenticity_tag, created_at, discount_enabled, discount_price
from products
where published = true;

grant select on public_products to anon, authenticated;
