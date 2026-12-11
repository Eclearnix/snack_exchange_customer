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
            ? 'rounded-none bg-gradient-to-br from-[#F3EEFF] via-[#FAFAFC] to-[#EDE9FE]'
            : 'rounded-xl bg-[#F3EEFF] border border-[#6D3FE0]/20 shrink-0'
        } flex items-center justify-center`}
      >
        <CupSoda className={isBanner ? 'h-14 w-14 text-[#6D3FE0]/70' : 'h-6 w-6 text-[#6D3FE0]'} />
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
