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
/** Só a vitrine gerada das artes passa pelo otimizador (images.localPatterns). */
export const isOptimizable = (url: string) =>
  /^\/imagens\/artes\/[^/?#]+$/.test(url);

export function ProductArt({
  name,
  imageUrl,
  priority = false,
  size = 480,
  sizes = `${size}px`,
  artistName,
}: {
  name: string;
  imageUrl: string | null;
  priority?: boolean;
  size?: number;
  /**
   * Largura exibida, para o srcset. Prefira px fixos: no celular o parser do
   * Chrome às vezes avalia a media query antes do viewport e baixa a maior.
   */
  sizes?: string;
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
      {/* A vitrine gerada da arte é otimizada; URL externa do /adm, não */}
      <Image
        src={imageUrl}
        alt={
          artistName
            ? `Adesivo ${name}, arte de ${artistName}`
            : `Adesivo ${name}`
        }
        width={size}
        height={size}
        unoptimized={!isOptimizable(imageUrl)}
        // fetchPriority="high" faz o React pré-carregar a imagem; com `sizes`
        // em px o pré-carregamento escolhe o mesmo arquivo do <img>
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        sizes={sizes}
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
          // Card: 150 a 280 px de largura
          sizes="240px"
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
