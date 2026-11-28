import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useReducedMotion } from './useReducedMotion';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

/**
 * useCinematicScroll
 * Orchestrates subtle, high-end GSAP ScrollTrigger animations across homepage sections.
 * Features:
 * - 3D Perspective reveals on section content blocks
 * - Smooth upward stagger on card grids
 * - Zero interference with Lenis or browser native scrolling
 * - Automatic disable on prefers-reduced-motion
 */
export function useCinematicScroll() {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (prefersReducedMotion || typeof window === 'undefined') return;

    const ctx = gsap.context(() => {
      // 1. Perspective Section Reveals
      const sections = document.querySelectorAll('.cinematic-reveal-section');
      sections.forEach((section) => {
        gsap.fromTo(
          section,
          {
            opacity: 0,
            y: 45,
            rotateX: 6,
            transformPerspective: 1000,
          },
          {
            opacity: 1,
            y: 0,
            rotateX: 0,
            duration: 0.85,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: section,
              start: 'top 85%',
              once: true,
            },
          }
        );
      });

      // 2. Staggered Card Grid Reveal
      const cardGrids = document.querySelectorAll('.cinematic-stagger-grid');
      cardGrids.forEach((grid) => {
        const cards = grid.children;
        if (cards && cards.length > 0) {
          gsap.fromTo(
            cards,
            {
              opacity: 0,
              y: 35,
              scale: 0.96,
            },
            {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.65,
              stagger: 0.08,
              ease: 'power2.out',
              scrollTrigger: {
                trigger: grid,
                start: 'top 88%',
                once: true,
              },
            }
          );
        }
      });
    });

    return () => ctx.revert();
  }, [prefersReducedMotion]);
}
