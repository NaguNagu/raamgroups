"use client";
import Link from "next/link";
import { WhatsappLogo } from "@phosphor-icons/react";
import { useShop, ProductCard } from "./shop";
import { ProductImage } from "./ui";
import { money, storefrontPrice } from "@/lib/domain";
export function ProductDetail({ id }: { id: string }) {
  const { products, add, settings } = useShop();
  const p = products.find((p) => p.id === id);
  if (!p)
    return (
      <div className="shell page-intro">
        <h1>Product unavailable</h1>
        <Link href="/products">Explore our products →</Link>
      </div>
    );
  return (
    <div className="shell detail-page">
      <div className="breadcrumb">
        <Link href="/products">All products</Link> / {p.category} / {p.name}
      </div>
      <div className="detail-grid">
        <ProductImage image={p.image} name={p.name} />
        <div>
          <span className="eyebrow">{p.category}</span>
          <h1>{p.name}</h1>
          <p>{p.description}</p>
          <h3>
            {storefrontPrice(p)
              ? `${money(storefrontPrice(p))} / ${p.unit}`
              : "Price on enquiry"}
          </h3>
          <p className="muted small">
            {p.sample
              ? "Contact us for available sizes and current stock."
              : p.stock > 0
                ? `${p.stock} ${p.unit} available`
                : "Currently out of stock"}
            {storefrontPrice(p) > 0
              ? " · GST and delivery confirmed with your order."
              : ""}
          </p>
          <div className="detail-actions">
            <button
              className="btn primary"
              disabled={!p.sample && p.stock <= 0}
              onClick={() => add(p)}
            >
              Add to cart →
            </button>
            <a
              className="btn outline"
              href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(`Hello Sri Raam Rope Merchants, I would like to know more about: ${p.name}`)}`}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsappLogo size={20} />
              Ask on WhatsApp
            </a>
          </div>
          <div className="detail-note">
            <strong>A little guidance goes a long way.</strong>
            <p>
              Share your intended use, required size and quantity on WhatsApp.
              Our team will confirm suitable options before you buy.
            </p>
          </div>
        </div>
      </div>
      <section className="related">
        <h2>You may also need</h2>
        <div className="product-grid">
          {products
            .filter((x) => x.id !== id)
            .slice(0, 4)
            .map((x) => (
              <ProductCard key={x.id} product={x} />
            ))}
        </div>
      </section>
    </div>
  );
}
