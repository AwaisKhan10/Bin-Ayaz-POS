import Image from "next/image";
import { cn } from "@/lib/utils";
import { isUploadedImage, productImage } from "@/lib/product-media";

export function ProductThumb({ product, className, sizes = "96px", alt }) {
  const src = productImage(product);
  const label = alt ?? product?.name ?? "";
  return (
    <span className={cn("relative block overflow-hidden bg-surface-2", className)}>
      {isUploadedImage(src) ? (
        <img src={src} alt={label} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <Image src={src} alt={label} fill className="object-cover" sizes={sizes} />
      )}
    </span>
  );
}
