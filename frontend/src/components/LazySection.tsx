import { useEffect, useRef, useState, type ReactNode } from "react";

interface LazySectionProps {
  children: ReactNode;
  /** Reserved space before the section scrolls into view (prevents layout shift). */
  minHeight?: number;
  rootMargin?: string;
}

/**
 * Viewport-aware mount boundary. Children (and therefore their data fetches)
 * are only rendered once the wrapper scrolls near the viewport, then stay
 * mounted. Uses IntersectionObserver with a pre-fetch margin.
 */
export function LazySection({
  children,
  minHeight = 320,
  rootMargin = "200px 0px",
}: LazySectionProps): ReactNode {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node) return;

    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible, rootMargin]);

  return (
    <div ref={ref} style={visible ? undefined : { minHeight }}>
      {visible ? children : null}
    </div>
  );
}
