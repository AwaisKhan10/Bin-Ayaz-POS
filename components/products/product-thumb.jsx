import Image from "next/image";
import { cn } from "@/lib/utils";
import { productImage } from "@/lib/product-media";

export function ProductThumb({ product, className, sizes = "96px", alt }) {
  const src = productImage(product);
  return (
    <span className={cn("relative block overflow-hidden bg-surface-2", className)}>
      <Image
        src={src}
        alt={alt ?? product?.name ?? ""}
        fill
        className="object-cover"
        sizes={sizes}
      />
    </span>
  );
}
