import Image from "next/image";
import { cn } from "@/lib/utils";
import { BRAND } from "@/config/brand";

export function BrandLogo({ className, width = 148, compact = false }) {
  return (
    <div className={cn("flex items-center", className)}>
      <Image
        src={BRAND.logoSrc}
        alt={BRAND.logoAlt}
        width={width}
        height={Math.round(width * 0.703)}
        style={{ height: compact ? 40 : 96, width: "auto" }}
        className="object-contain"
        priority
      />
    </div>
  );
}
