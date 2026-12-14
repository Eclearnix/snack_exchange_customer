import { useEffect, useState } from 'react';
import { CupSoda } from 'lucide-react';
import { getDefaultProductImage, resolveProductImageUrl } from '../../utils/image';

export default function ProductImage({
  src,
  alt,
  category = '',
  className = 'h-14 w-14',
  variant = 'thumb',
}) {
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const resolvedSrc = resolveProductImageUrl(src);
  const fallbackSrc = getDefaultProductImage(alt, category);
  const displaySrc = !resolvedSrc || failed ? fallbackSrc : resolvedSrc;

  useEffect(() => {
    setFailed(false);
    setFallbackFailed(false);
  }, [resolvedSrc, fallbackSrc]);

  const isBanner = variant === 'banner';

  if (!displaySrc || (failed && fallbackFailed)) {
    return (
      <div
        className={`${className} ${
          isBanner
            ? 'rounded-none bg-gradient-to-br from-[#EAFCE2] via-[#FAFAFC] to-[#D2F5C4]'
            : 'rounded-xl bg-[#EAFCE2] border border-[#4CBB17]/20 shrink-0'
        } flex items-center justify-center`}
      >
        <CupSoda className={isBanner ? 'h-14 w-14 text-[#4CBB17]/70' : 'h-6 w-6 text-[#4CBB17]'} />
      </div>
    );
  }

  return (
    <img
      src={displaySrc}
      alt={alt}
      onError={() => {
        if (!failed && resolvedSrc) setFailed(true);
        else setFallbackFailed(true);
      }}
      className={
        isBanner
          ? `${className} object-contain object-center bg-[#FAFAFC]`
          : `${className} rounded-xl object-cover border border-[#E5E7EB] bg-[#FAFAFC] shrink-0`
      }
    />
  );
}
