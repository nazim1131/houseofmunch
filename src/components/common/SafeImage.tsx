import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { Icon } from "@/components/common/Icon";

interface SafeImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "onError"> {
  fallbackLabel?: string;
}

/**
 * Image wrapper that gracefully falls back to a styled placeholder when a URL
 * is missing or fails to load, avoiding broken browser image icons.
 */
export function SafeImage({
  src,
  alt,
  className = "",
  fallbackLabel,
  decoding = "async",
  ...rest
}: SafeImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const broken = !src || failedSrc === src;

  useEffect(() => {
    const img = imgRef.current;
    if (!src || !img) return;
    // Handle SSR images that already finished with a 404 before React attached onError.
    if (img.complete && img.naturalWidth === 0) {
      setFailedSrc((prev) => (prev === src ? prev : src));
    }
  }, [src]);

  if (broken) {
    return (
      <div
        role="img"
        aria-label={alt || fallbackLabel || "Dish image unavailable"}
        className={`flex items-center justify-center bg-light-surface-container text-light-on-surface-variant ${className}`}
      >
        <Icon name="restaurant" className="text-headline-md" />
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      decoding={decoding}
      className={className}
      onError={() => setFailedSrc((prev) => (prev === src ? prev : src))}
      {...rest}
    />
  );
}
