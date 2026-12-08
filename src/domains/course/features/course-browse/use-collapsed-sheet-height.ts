import { useLayoutEffect, useRef, useState } from 'react';

export const useCollapsedSheetHeight = () => {
  const measurementRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(78);

  useLayoutEffect(() => {
    const element = measurementRef.current;
    if (!element) return;

    const updateHeight = () =>
      setHeight(element.getBoundingClientRect().height);
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { height, measurementRef };
};
