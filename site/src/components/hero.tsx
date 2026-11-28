"use client";

import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { defaultWebsiteCmsDocument, type WebsiteHeroConfig } from "@/lib/cms";

type HeroProps = {
  config?: WebsiteHeroConfig;
};

const initialIndex = 0;

export function Hero({ config = defaultWebsiteCmsDocument.hero }: HeroProps) {
  const activeSlides = config.slides.filter((slide) => slide.visible);
  const slides = activeSlides.length > 0 ? activeSlides : defaultWebsiteCmsDocument.hero.slides;

  const [index, setIndex] = useState(initialIndex);
  const [paused, setPaused] = useState(false);

  const safeIndex = index >= slides.length ? 0 : index;

  useEffect(() => {
    if (paused || slides.length <= 1) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;

    const timer = window.setInterval(() => {
      setIndex((value) => (value + 1) % slides.length);
    }, 6500);

    return () => window.clearInterval(timer);
  }, [paused, slides.length]);

  function goTo(next: number) {
    setIndex((next + slides.length) % slides.length);
  }

  if (!config.enabled) return null;

  const current = slides[safeIndex];
  const currentNumber = String(safeIndex + 1).padStart(2, "0");
  const totalNumber = String(slides.length).padStart(2, "0");

  return (
    <section id="inicio" className="hero" aria-label="Trabalhos em destaque">
      <div className="hero-photos" aria-hidden="true">
        {slides.map((slide, slideIndex) => (
          <Image
            key={`${slide.id}-${slide.src}`}
            src={slide.src}
            alt=""
            fill
            quality={90}
            sizes="(max-width: 560px) 100vw, (max-width: 800px) 93vw, 75vw"
            className={slideIndex === safeIndex ? "active" : undefined}
            priority={slideIndex === initialIndex}
            loading={slideIndex === initialIndex ? "eager" : "lazy"}
            fetchPriority={slideIndex === initialIndex ? "high" : "auto"}
            style={{ objectFit: "cover", objectPosition: slide.position || "50% 50%" }}
          />
        ))}
      </div>
      <div className="hero-shade" />
      <div className="hero-content">
        <span className="eyebrow">{config.eyebrow}</span>
        <h1>
          {config.headlineLine1}
          <br />
          {config.headlineLine2}
          <br />
          <em>{config.headlineEmphasis}</em>
        </h1>
        <p>{config.subtitle}</p>
        <div className="hero-actions">
          <Link href="/orcamento" className="button gold">
            {config.primaryCtaLabel}
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
          <a href="#projetos" className="text-link">
            {config.secondaryCtaLabel}
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>
      </div>
      <div className="hero-bottom">
        <span className="hero-side-note">{config.sideNote}</span>
        <div className="hero-caption" aria-live="polite">
          <span className="micro">EM DESTAQUE / {currentNumber}</span>
          <span>{current.title}</span>
          <small>{current.finish}</small>
        </div>
        <div className="hero-controls">
          <button type="button" aria-label="Trabalho anterior" onClick={() => goTo(safeIndex - 1)}>
            <ChevronLeft size={19} aria-hidden="true" />
          </button>
          <span>
            {currentNumber} <span className="dim">/ {totalNumber}</span>
          </span>
          <button type="button" aria-label="Trabalho seguinte" onClick={() => goTo(safeIndex + 1)}>
            <ChevronRight size={19} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={paused ? "Retomar apresentação" : "Pausar apresentação"}
            aria-pressed={paused}
            onClick={() => setPaused((value) => !value)}
          >
            {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <div className="hero-timeline">
        {slides.map((slide, slideIndex) => (
          <button
            key={`${slide.id}-${slide.src}`}
            type="button"
            className={slideIndex === safeIndex ? "active" : undefined}
            aria-label={`Mostrar ${slide.title}`}
            aria-pressed={slideIndex === safeIndex}
            onClick={() => goTo(slideIndex)}
          >
            <span />
          </button>
        ))}
      </div>
    </section>
  );
}
