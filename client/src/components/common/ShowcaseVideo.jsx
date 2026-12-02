import { useEffect, useRef } from 'react';

const SHOWCASE_VIDEO_SRC = encodeURI(
  '/images/Beverage_bottles_commercial_anim\u2026_e7f7259e_1080p.mp4'
);

/**
 * Plays the auth showcase video reliably once per page load/refresh.
 * Explicitly sets DOM muted/defaultMuted before calling .play() so browsers
 * never block autoplay after a normal refresh.
 */
export default function ShowcaseVideo({ className = '' }) {
  const videoRef = useRef(null);
  const endedRef = useRef(false);

  const tryPlayOnce = () => {
    const video = videoRef.current;
    if (!video || endedRef.current) return;

    video.defaultMuted = true;
    video.muted = true;

    if (video.paused && !video.ended) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    endedRef.current = false;
    video.defaultMuted = true;
    video.muted = true;
    if (video.readyState >= 2) {
      video.currentTime = 0;
      tryPlayOnce();
    }

    return () => {
      video.pause();
    };
  }, []);

  return (
    <video
      ref={videoRef}
      src={SHOWCASE_VIDEO_SRC}
      autoPlay
      muted
      playsInline
      preload="auto"
      onLoadedData={tryPlayOnce}
      onCanPlay={tryPlayOnce}
      onEnded={() => {
        endedRef.current = true;
      }}
      className={className}
      aria-label="Snack Exchange beverage market showcase video"
    />
  );
}
