import Image from "next/image";
import Link from "next/link";
import {
  BADGE_LABELS,
  type Badge,
  type ProductSummary,
} from "@/modules/catalog";
import { formatBRL } from "@/shared/money";

export function Badges({ badges }: { badges: Badge[] }) {
  if (badges.length === 0) return null;
  return (
    <span className="badges">
      {badges.map((badge) => (
        <span key={badge} className="badge badge-cta">
          {BADGE_LABELS[badge]}
        </span>
      ))}
    </span>
  );
}

/** Arte do produto; sem imagem, um adesivo com a inicial (o upload chega na curadoria). */
export function ProductArt({
  name,
  imageUrl,
  priority = false,
  size = 480,
  artistName,
}: {
  name: string;
  imageUrl: string | null;
  priority?: boolean;
  size?: number;
  /** Entra no texto alternativo ("Adesivo X, arte de Y"). */
  artistName?: string;
}) {
  if (!imageUrl) {
    return (
      <div className="product-art product-art-empty" aria-hidden="true">
        <span>{name.trim().charAt(0).toUpperCase()}</span>
      </div>
    );
  }
  return (
    <div className="product-art">
      {/* URL externa definida no /adm: sem otimização até o FileStorage (Sprint 6) */}
      <Image
        src={imageUrl}
        alt={
          artistName
            ? `Adesivo ${name}, arte de ${artistName}`
            : `Adesivo ${name}`
        }
        width={size}
        height={size}
        unoptimized
        priority={priority}
        sizes={`(max-width: 600px) 50vw, ${size}px`}
      />
    </div>
  );
}

export function ProductCard({
  product,
  priority = false,
  headingLevel = 3,
}: {
  product: ProductSummary;
  priority?: boolean;
  headingLevel?: 2 | 3;
}) {
  const Heading = `h${headingLevel}` as const;
  return (
    <article className="product-card">
      <Link href={`/adesivos/${product.slug}`}>
        <ProductArt
          name={product.name}
          imageUrl={product.imageUrl}
          priority={priority}
        />
        <div className="product-card-body">
          <Badges badges={product.badges} />
          <Heading className="product-name">{product.name}</Heading>
          {product.categoryName && (
            <p className="product-meta">{product.categoryName}</p>
          )}
          <p className="product-price">
            <span className="product-meta">a partir de </span>
            {formatBRL(product.priceFromCents)}
          </p>
        </div>
      </Link>
    </article>
  );
}

export function ProductGrid({
  products,
  label,
  priorityCount = 0,
  headingLevel = 3,
}: {
  products: ProductSummary[];
  label: string;
  priorityCount?: number;
  headingLevel?: 2 | 3;
}) {
  return (
    <ul className="product-grid" aria-label={label}>
      {products.map((product, i) => (
        <li key={product.id}>
          <ProductCard
            product={product}
            priority={i < priorityCount}
            headingLevel={headingLevel}
          />
        </li>
      ))}
    </ul>
  );
}
