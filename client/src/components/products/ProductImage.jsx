import { useEffect, useState } from 'react';
import { CupSoda } from 'lucide-react';
import { resolveProductImageUrl } from '../../utils/image';

export default function ProductImage({
  src,
  alt,
  className = 'h-14 w-14',
  variant = 'thumb',
}) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveProductImageUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  const isBanner = variant === 'banner';

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`${className} ${
          isBanner
            ? 'rounded-none bg-gradient-to-br from-[#DCF9E2] via-[#FAFAFC] to-[#B9F0C2]'
            : 'rounded-xl bg-[#DCF9E2] border border-[#7CE08A]/20 shrink-0'
        } flex items-center justify-center`}
      >
        <CupSoda className={isBanner ? 'h-14 w-14 text-[#15803D]/70' : 'h-6 w-6 text-[#15803D]'} />
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      onError={() => setFailed(true)}
      className={
        isBanner
          ? `${className} object-contain object-center bg-[#FAFAFC]`
          : `${className} rounded-xl object-cover border border-[#E5E7EB] bg-[#FAFAFC] shrink-0`
      }
    />
  );
}
