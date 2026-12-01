// Texto rotativo animado con motion/react, adaptado a los tokens CSS y prefers-reduced-motion.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'motion/react';
import './RotatingText.css';

function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

const SPRING = { type: 'spring', damping: 25, stiffness: 300 };

const RotatingText = forwardRef((props, ref) => {
  const {
    texts = [],
    transition = SPRING,
    initial = { y: '100%', opacity: 0 },
    animate = { y: 0, opacity: 1 },
    exit = { y: '-115%', opacity: 0 },
    highlight = false,
    highlightColor = 'var(--gold)',
    animatePresenceMode = 'wait',
    animatePresenceInitial = false,
    rotationInterval = 2400,
    staggerDuration = 0.02,
    staggerFrom = 'first',
    loop = true,
    auto = true,
    pauseOnHover = true,
    splitBy = 'characters',
    onNext,
    mainClassName,
    splitLevelClassName,
    elementLevelClassName,
    style,
    ...rest
  } = props;

  const [currentTextIndex, setCurrentTextIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const indexRef = useRef(0);
  const reduceMotion = useReducedMotion();

  const lastIndex = Math.max(texts.length - 1, 0);
  const activeIndex = Math.min(currentTextIndex, lastIndex);

  const elements = useMemo(() => {
    const currentText = texts[activeIndex] ?? '';
    if (splitBy === 'words') {
      return currentText.split(' ').map((word, i, arr) => ({
        characters: [word],
        needsSpace: i !== arr.length - 1,
      }));
    }
    const words = currentText.split(' ');
    return words.map((word, i) => ({
      characters: Array.from(word),
      needsSpace: i !== words.length - 1,
    }));
  }, [texts, activeIndex, splitBy]);

  const totalChars = useMemo(
    () => elements.reduce((sum, word) => sum + word.characters.length, 0),
    [elements]
  );

  const getStaggerDelay = (index) => {
    if (reduceMotion) return 0;
    if (staggerFrom === 'last') return (totalChars - 1 - index) * staggerDuration;
    if (staggerFrom === 'center') return Math.abs(Math.floor(totalChars / 2) - index) * staggerDuration;
    return index * staggerDuration;
  };

  const goTo = useCallback(
    (index) => {
      if (index === indexRef.current) return;
      indexRef.current = index;
      setCurrentTextIndex(index);
      onNext?.(index);
    },
    [onNext]
  );

  const next = useCallback(() => {
    const current = Math.min(indexRef.current, lastIndex);
    goTo(current < lastIndex ? current + 1 : loop ? 0 : current);
  }, [lastIndex, loop, goTo]);

  const previous = useCallback(() => {
    const current = Math.min(indexRef.current, lastIndex);
    goTo(current > 0 ? current - 1 : loop ? lastIndex : current);
  }, [lastIndex, loop, goTo]);

  useImperativeHandle(ref, () => ({ next, previous, jumpTo: goTo, reset: () => goTo(0) }), [
    next,
    previous,
    goTo,
  ]);

  useEffect(() => {
    if (!auto || (pauseOnHover && hovered) || texts.length <= 1) return undefined;
    const id = setTimeout(next, rotationInterval);
    return () => clearTimeout(id);
  }, [next, rotationInterval, auto, pauseOnHover, hovered, activeIndex, texts.length]);

  const blockStyle = highlight
    ? { ...style, backgroundColor: highlightColor, color: 'var(--gold-ink)' }
    : style;

  return (
    <MotionConfig reducedMotion="user">
      <motion.span
        className={cn('text-rotate', highlight && 'text-rotate-highlight', mainClassName)}
        {...rest}
        style={blockStyle}
        onMouseEnter={() => pauseOnHover && setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        transition={transition}
      >
        <span className="text-rotate-sr-only">{texts[activeIndex]}</span>
        <AnimatePresence mode={animatePresenceMode} initial={animatePresenceInitial}>
          <motion.span key={activeIndex} className="text-rotate" aria-hidden="true">
            {elements.map((wordObj, wordIndex, array) => {
              const prevCount = array
                .slice(0, wordIndex)
                .reduce((sum, w) => sum + w.characters.length, 0);
              return (
                <span key={wordIndex} className={cn('text-rotate-word', splitLevelClassName)}>
                  {wordObj.characters.map((char, charIndex) => {
                    const delay = getStaggerDelay(prevCount + charIndex);
                    return (
                      <motion.span
                        key={charIndex}
                        initial={reduceMotion ? false : initial}
                        animate={animate}
                        exit={reduceMotion ? { opacity: 0 } : exit}
                        transition={reduceMotion ? { duration: 0 } : { ...transition, delay }}
                        className={cn('text-rotate-element', elementLevelClassName)}
                      >
                        {char}
                      </motion.span>
                    );
                  })}
                  {wordObj.needsSpace && <span className="text-rotate-space"> </span>}
                </span>
              );
            })}
          </motion.span>
        </AnimatePresence>
      </motion.span>
    </MotionConfig>
  );
});

RotatingText.displayName = 'RotatingText';
export default RotatingText;
