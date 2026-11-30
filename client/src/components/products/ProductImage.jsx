import { useState } from 'react';
import { CupSoda } from 'lucide-react';

export default function ProductImage({ src, alt, className = 'h-14 w-14' }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} rounded-xl bg-market-bg border border-slate-800 flex items-center justify-center shrink-0`}
      >
        <CupSoda className="h-6 w-6 text-market-blue" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${className} rounded-xl object-cover border border-slate-800 bg-market-bg shrink-0`}
    />
  );
}
