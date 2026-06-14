import { useRef, useEffect } from 'react';
import lottie from 'lottie-web';

export default function LottieWrapper({ path, animationData, loop = true, autoplay = true, style }) {
  const container = useRef(null);

  useEffect(() => {
    if (!container.current) return;

    const anim = lottie.loadAnimation({
      container: container.current,
      renderer: 'svg',
      loop,
      autoplay,
      animationData: animationData || null,
      path: animationData ? undefined : path,
    });

    return () => anim.destroy();
  }, [path, animationData, loop, autoplay]);

  return (
    <div ref={container} style={{ width: '100%', height: '100%', ...style }} />
  );
}
