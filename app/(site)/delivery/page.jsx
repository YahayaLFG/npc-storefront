import DeliveryCalculator from './DeliveryCalculator';
import { buildWhatsAppLink } from '@/lib/whatsapp';

export const metadata = { title: 'Freight & Pickup — NPC' };

export default function DeliveryPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-14 md:px-8 md:py-20">
      <p className="font-mono text-xs uppercase tracking-[0.3em] text-ink-fog">Freight &amp; Pickup</p>
      <h1 className="mt-3 font-display text-3xl font-medium tracking-tight text-ink md:text-4xl">Delivery, pickup &amp; timing</h1>
      <div className="mt-6 space-y-4 text-sm leading-relaxed text-ink-fog">
        <p>Orders typically arrive in about 2 weeks.</p>
        <p>Pay for your products at checkout. Freight to Nigeria is billed separately once your shipment is ready, based on its actual chargeable weight.</p>
        <p>When your order is ready, you can pick it up in Lekki, Lagos. We will share the exact pickup details.</p>
        <p>Prefer delivery? Request it on WhatsApp. We will confirm availability and any delivery cost with you.</p>
      </div>
      <a href={buildWhatsAppLink('Hey NPC, I would like to request delivery for my order in Lekki, Lagos.')} target="_blank" rel="noopener noreferrer" className="mt-8 inline-block rounded-full bg-ink px-6 py-3 text-sm text-canvas">Request delivery on WhatsApp</a>
      <div className="mt-10"><DeliveryCalculator /></div>
    </div>
  );
}
