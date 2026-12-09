"use client";

import { ArrowUpRight, Eye, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useRef, useState } from "react";
import { InstagramIcon } from "@/components/brand-icons";
import { featuredReels, type ReelItem } from "@/lib/reels";

type ReelsSectionProps = {
  reels?: ReelItem[];
  instagramUrl?: string;
};

export function ReelsSection({
  reels = featuredReels,
  instagramUrl = "https://www.instagram.com/x_motion.wrap/",
}: ReelsSectionProps) {
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  function togglePlay(id: string) {
    const target = videoRefs.current[id];
    if (!target) return;

    if (playingId === id && !target.paused) {
      target.pause();
      setPlayingId(null);
      return;
    }

    for (const [otherId, el] of Object.entries(videoRefs.current)) {
      if (otherId !== id && el && !el.paused) {
        el.pause();
      }
    }

    target.muted = muted;
    void target.play().then(
      () => {
        setPlayingId(id);
      },
      () => {
        // Fallback to muted playback if browser blocks unmuted play
        target.muted = true;
        setMuted(true);
        void target.play().then(
          () => setPlayingId(id),
          () => setPlayingId(null),
        );
      },
    );
  }

  function toggleMute(id: string) {
    const nextMuted = !muted;
    setMuted(nextMuted);
    const el = videoRefs.current[id];
    if (el) {
      el.muted = nextMuted;
    }
  }

  return (
    <section id="videos" className="reels-section section-pad">
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            EM MOVIMENTO <i aria-hidden="true" /> INSTAGRAM REELS
          </span>
          <h2>
            Processo e detalhe
            <br />
            <em>em vídeo</em>
          </h2>
        </div>
        <p>
          Os vídeos mais vistos do nosso atelier em Barcelos. Preparação,
          aplicação e o resultado final sem filtros.
        </p>
      </div>

      <div className="reels-grid">
        {reels.map((reel) => {
          const isPlaying = playingId === reel.id;
          return (
            <article key={reel.id} className="reel-card">
              <div className="reel-frame">
                <video
                  ref={(node) => {
                    videoRefs.current[reel.id] = node;
                  }}
                  src={reel.videoSrc}
                  poster={reel.posterSrc}
                  playsInline
                  loop
                  preload="metadata"
                  onEnded={() => {
                    if (playingId === reel.id) setPlayingId(null);
                  }}
                  onClick={() => togglePlay(reel.id)}
                  aria-label={`Vídeo ${reel.title}: ${reel.subtitle}`}
                />

                <span className="project-tag">{reel.tag}</span>

                <button
                  type="button"
                  className={isPlaying ? "reel-play-btn is-playing" : "reel-play-btn"}
                  onClick={() => togglePlay(reel.id)}
                  aria-label={isPlaying ? `Pausar ${reel.title}` : `Reproduzir ${reel.title}`}
                >
                  {isPlaying ? (
                    <Pause size={20} aria-hidden="true" />
                  ) : (
                    <Play size={20} aria-hidden="true" />
                  )}
                </button>

                {isPlaying ? (
                  <button
                    type="button"
                    className="reel-mute-btn"
                    onClick={() => toggleMute(reel.id)}
                    aria-label={muted ? "Ativar som" : "Silenciar som"}
                  >
                    {muted ? (
                      <VolumeX size={16} aria-hidden="true" />
                    ) : (
                      <Volume2 size={16} aria-hidden="true" />
                    )}
                  </button>
                ) : null}

                <span className="reel-views-pill">
                  <Eye size={12} aria-hidden="true" />
                  {reel.viewsLabel}
                </span>
              </div>

              <div className="reel-meta">
                <div>
                  <h3>{reel.title}</h3>
                  <p>{reel.subtitle}</p>
                </div>
                <a
                  href={reel.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="reel-ig-link"
                  aria-label={`Ver ${reel.title} no Instagram`}
                >
                  <InstagramIcon size={15} />
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              </div>
            </article>
          );
        })}
      </div>

      <div className="portfolio-footer">
        <span>Mais bastidores, entregas e detalhes diários no nosso perfil.</span>
        <a href={instagramUrl} target="_blank" rel="noopener noreferrer">
          <InstagramIcon size={16} />
          <span>Ver todos os Reels em @x_motion.wrap</span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
