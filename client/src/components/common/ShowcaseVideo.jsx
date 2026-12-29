import { useEffect, useRef } from 'react';

const SHOWCASE_VIDEO_SRC = '/videos/snack%20Exchange%20-%20Admin%203.mp4?v=4';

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
    video.load();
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
      loop
      muted
      playsInline
      preload="auto"
      onLoadedData={tryPlayOnce}
      onCanPlay={tryPlayOnce}
      className={className}
      aria-label="Snack Exchange beverage market showcase video"
    >
      <source src={SHOWCASE_VIDEO_SRC} type="video/mp4" />
    </video>
  );
}
