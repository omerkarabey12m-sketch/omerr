"use client";

import { useEffect, useRef, useState } from "react";

// ─────────────────────────────────────────────────────────────
// Otomatik oynayan video hero (scroll yok) — video kendiliğinden
// döngüde oynar, başlık/tagline/CTA zamanlı olarak belirir.
// ─────────────────────────────────────────────────────────────

export interface MetroHeroProps {
  videoSrc?: string;
  title?: string;
  tagline?: string;
  ctaLabel?: string;
  onCtaClick?: () => void;
  signature?: { name: string; url: string } | false;
  className?: string;
  style?: React.CSSProperties;
}

const DEFAULT_VIDEO =
  "https://cdn.21st.dev/assets/mirror/21/21a77eac28eacbb7e142016eefeaa0b4a766619e51113629a3bc6df6af066c0f.mp4";
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const COL_BG = "#05070d";
const COL_TEXT = "#f2f4f8";

export default function MetroHero({
  videoSrc = DEFAULT_VIDEO,
  title = "Hoş geldin Kerem Yayla",
  tagline,
  ctaLabel = "Evrene Geçiş Yap",
  onCtaClick,
  signature = false,
  className,
  style,
}: MetroHeroProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [showTitle, setShowTitle] = useState(false);
  const [showTagline, setShowTagline] = useState(false);
  const [showCta, setShowCta] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onLoadedData = () => setReady(true);
    video.addEventListener("loadeddata", onLoadedData);
    video.play().catch(() => {});

    const onTimeUpdate = () => {
      if (progressBarRef.current && video.duration) {
        progressBarRef.current.style.transform = `scaleX(${video.currentTime / video.duration})`;
      }
    };
    video.addEventListener("timeupdate", onTimeUpdate);

    const t1 = setTimeout(() => setShowTitle(true), 250);
    const t2 = setTimeout(() => setShowTagline(true), 1400);
    const t3 = setTimeout(() => setShowCta(true), 2000);

    return () => {
      video.removeEventListener("loadeddata", onLoadedData);
      video.removeEventListener("timeupdate", onTimeUpdate);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  return (
    <div
      className={className}
      style={{
        position: "relative",
        height: "100dvh",
        width: "100%",
        overflow: "hidden",
        background: COL_BG,
        ...style,
      }}
    >
      <video
        ref={videoRef}
        src={videoSrc}
        muted
        loop
        playsInline
        autoPlay
        preload="auto"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          opacity: ready ? 1 : 0,
          transition: "opacity 0.8s ease",
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(5,7,13,0.45), rgba(5,7,13,0.1) 35%, rgba(5,7,13,0.2) 65%, rgba(5,7,13,0.65))",
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
          padding: "0 6%",
          textAlign: "center",
        }}
      >
        <span
          style={{
            fontFamily: SANS,
            fontWeight: 800,
            fontSize: "clamp(28px, 6vw, 80px)",
            lineHeight: 1.05,
            letterSpacing: "-0.02em",
            color: COL_TEXT,
            textShadow: "0 4px 30px rgba(0,0,0,0.5)",
            opacity: showTitle ? 1 : 0,
            transform: showTitle ? "translateY(0) scale(1)" : "translateY(-16px) scale(0.97)",
            filter: showTitle ? "blur(0px)" : "blur(8px)",
            transition: "opacity 0.9s ease, transform 0.9s ease, filter 0.9s ease",
          }}
        >
          {title}
        </span>

        {tagline && (
          <span
            style={{
              fontFamily: SANS,
              fontWeight: 600,
              fontSize: "clamp(16px, 2.6vw, 28px)",
              color: COL_TEXT,
              opacity: showTagline ? 0.9 : 0,
              transform: showTagline ? "translateY(0)" : "translateY(14px)",
              transition: "opacity 0.8s ease, transform 0.8s ease",
            }}
          >
            {tagline}
          </span>
        )}

        <button
          onClick={onCtaClick}
          style={{
            marginTop: 16,
            fontFamily: SANS,
            fontWeight: 700,
            fontSize: "clamp(14px, 1.8vw, 18px)",
            letterSpacing: "0.02em",
            color: COL_BG,
            background: "linear-gradient(135deg, #7c3aed, #22d3ee)",
            border: "none",
            borderRadius: 999,
            padding: "14px 34px",
            cursor: "pointer",
            opacity: showCta ? 1 : 0,
            transform: showCta ? "translateY(0)" : "translateY(14px)",
            transition: "opacity 0.7s ease, transform 0.7s ease, box-shadow 0.2s ease",
            boxShadow: "0 0 24px rgba(124,58,237,0.5)",
            pointerEvents: showCta ? "auto" : "none",
          }}
        >
          {ctaLabel}
        </button>
      </div>

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 2,
          background: "rgba(255,255,255,0.12)",
        }}
      >
        <div
          ref={progressBarRef}
          style={{
            height: "100%",
            width: "100%",
            background: "linear-gradient(90deg, rgba(255,255,255,0.5), rgba(255,255,255,0.95))",
            transform: "scaleX(0)",
            transformOrigin: "left center",
          }}
        />
      </div>

      {signature && (
        <span
          style={{
            position: "absolute",
            right: "clamp(12px, 2.5vw, 24px)",
            bottom: "clamp(10px, 2vw, 18px)",
            fontFamily: SANS,
            fontWeight: 500,
            fontSize: "clamp(11px, 1.4vw, 13px)",
            color: "rgba(220,224,232,0.6)",
            zIndex: 2,
          }}
        >
          by{" "}
          <a
            href={signature.url}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "rgba(220,224,232,0.6)", textDecoration: "none" }}
          >
            {signature.name}
          </a>
        </span>
      )}
    </div>
  );
}
