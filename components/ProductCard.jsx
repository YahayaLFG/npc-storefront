import Image from 'next/image';
import Link from 'next/link';
import CurrencyPrice from './CurrencyPrice';

export default function ProductCard({ product, index = 0 }) {
  const range = product.priceRange;
  const pricesDiffer = range && range.min !== range.max;

  return (
    <Link href={`/product/${product.id}`} className="group flex flex-col text-ink">
      <div className="reticle relative aspect-[4/5] w-full overflow-hidden bg-canvas-alt">
        <Image
          src={product.image}
          alt={product.name}
          fill
          sizes="(max-width: 768px) 50vw, 25vw"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
        />
        {(product.isNewArrival || product.isFeatured) && (
          <span className="absolute left-3 top-3 bg-canvas/90 px-2 py-1 font-mono text-[9px] uppercase tracking-widest text-ink">
            {product.isNewArrival ? 'New' : 'Featured'}
          </span>
        )}
        {product.discountEnabled && product.discountPercent > 0 && (
          <span className="absolute right-3 top-3 bg-white px-2 py-1 font-mono text-[9px] uppercase tracking-widest text-ink">
            {product.discountPercent}% off
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-1">
        <span className="font-mono text-[10px] uppercase tracking-widest text-ink-fog">
          {product.category}
          {product.authenticityTag && ` · ${product.authenticityTag}`}
        </span>
        <h3 className="font-display text-base font-semibold leading-snug tracking-tight text-ink md:text-lg">
          {product.name}
        </h3>
        <span className="flex flex-wrap items-baseline gap-x-2 font-body text-sm font-semibold tracking-normal text-ink">
          {pricesDiffer && <span>From</span>}
          <CurrencyPrice amountNgn={range ? range.min : product.discountEnabled ? product.discountPrice : product.price} />
          {product.discountEnabled && (
            <del className="text-xs font-normal text-ink-fog">
              <CurrencyPrice amountNgn={range?.regularMin ?? product.price} />
            </del>
          )}
        </span>
      </div>
    </Link>
  );
}
