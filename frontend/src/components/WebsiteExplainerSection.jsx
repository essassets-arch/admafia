import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Play, RotateCcw } from 'lucide-react';
import './websiteExplainer.css';

const EXPLAINER_CHAPTERS = [
  { id: 'problem', time: '0:00', label: '1. The Problem', startSec: 0, endSec: 23.79 },
  { id: 'solution', time: '0:24', label: '2. What Is Ad Mafia', startSec: 23.79, endSec: 44.66 },
  { id: 'setup', time: '0:45', label: '3. 20s WhatsApp Login', startSec: 44.66, endSec: 64.08 },
  { id: 'pricing', time: '1:04', label: '4. Next-Day & Pricing', startSec: 64.08, endSec: 97.81 },
  { id: 'crm', time: '1:38', label: '5. Live Alerts & CRM', startSec: 97.81, endSec: 115.20 },
  { id: 'roi', time: '1:55', label: '6. Profit Math', startSec: 115.20, endSec: 135.43 },
];

export default function WebsiteExplainerSection({ dailyRate = '₹550/day', isAuthenticated = false, onPrimaryAction }) {
  const videoRef = useRef(null);
  const sectionRef = useRef(null);
  const [hasStarted, setHasStarted] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [activeChapterId, setActiveChapterId] = useState('problem');

  const playFrom = (sec) => {
    setHasStarted(true);
    setIsEnded(false);
    const el = videoRef.current;
    if (!el) return;
    try {
      el.currentTime = sec;
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // ignore autoplay blocks; native controls remain active
    }
  };

  useEffect(() => {
    const handleOpenVideo = () => {
      if (sectionRef.current) {
        sectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setTimeout(() => playFrom(0), 320);
    };
    window.addEventListener('admafia:play-explainer', handleOpenVideo);
    return () => window.removeEventListener('admafia:play-explainer', handleOpenVideo);
  }, []);

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    const t = el.currentTime;
    const hit = EXPLAINER_CHAPTERS.find((c) => t >= c.startSec && t < c.endSec);
    if (hit && hit.id !== activeChapterId) {
      setActiveChapterId(hit.id);
    }
  };

  return (
    <section
      id="explainer-video"
      ref={sectionRef}
      className="am-explainer-sec"
      aria-labelledby="h-explainer"
    >
      <div className="wrap">
        <div className="am-explainer-head">
          <div className="am-explainer-eyebrow">
            <Play size={14} fill="currentColor" aria-hidden="true" />
            <span>2-Minute Hinglish Walkthrough</span>
          </div>
          <h2 id="h-explainer">
            See Exactly How Ad Mafia Brings Daily Buyers to Your Phone
          </h2>
          <p className="lead am-explainer-sub">
            Watch step-by-step how to start in 20 seconds, why booking tomorrow&apos;s slot brings serious enquiries, and how businesses recover their budget in 1–2 deals.
          </p>
        </div>

        <div className="am-explainer-stage">
          <div className="am-video-shell">
            <video
              ref={videoRef}
              className="am-video-el"
              src="/videos/admafia-explainer-16x9.mp4"
              poster="/videos/admafia-explainer-poster.jpg"
              controls={hasStarted}
              playsInline
              preload="metadata"
              onPlay={() => {
                setHasStarted(true);
                setIsEnded(false);
              }}
              onTimeUpdate={handleTimeUpdate}
              onEnded={() => setIsEnded(true)}
            >
              <track
                kind="captions"
                src="/videos/admafia-explainer-16x9.vtt"
                srcLang="hi"
                label="Hinglish Captions"
              />
            </video>

            {!hasStarted && (
              <button
                type="button"
                className="am-video-poster-btn"
                onClick={() => playFrom(0)}
                aria-label="Play 2-minute Ad Mafia walkthrough video"
              >
                <span className="am-play-ring">
                  <Play size={34} fill="currentColor" style={{ marginLeft: 4 }} aria-hidden="true" />
                </span>
                <span className="am-play-meta">
                  <strong>Watch Full Guide (2:15)</strong>
                  <span>Clear Hinglish · Step-by-Step Demo</span>
                </span>
              </button>
            )}

            {isEnded && (
              <div className="am-video-end-overlay">
                <div className="am-video-end-card">
                  <div className="am-end-kicker">Ready to Start?</div>
                  <h3>Book Tomorrow&apos;s Lead Slot in 20 Seconds</h3>
                  <div className="am-end-actions">
                    <button
                      type="button"
                      className="btn"
                      onClick={(e) => onPrimaryAction?.(e)}
                    >
                      <span>{isAuthenticated ? 'Open Client Dashboard' : `Start From ${dailyRate}`}</span>
                      <ArrowRight size={17} strokeWidth={2.5} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="am-replay-btn"
                      onClick={() => playFrom(0)}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      <span>Replay Guide</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Clickable Chapter Jump Pills */}
          <div className="am-chapters-bar" role="group" aria-label="Jump to video chapter">
            {EXPLAINER_CHAPTERS.map((ch) => {
              const active = activeChapterId === ch.id && hasStarted;
              return (
                <button
                  key={ch.id}
                  type="button"
                  className={`am-chapter-pill${active ? ' is-active' : ''}`}
                  onClick={() => playFrom(ch.startSec)}
                >
                  <span className="am-chapter-time">{ch.time}</span>
                  <span className="am-chapter-label">{ch.label}</span>
                </button>
              );
            })}
          </div>

          {/* Bottom Conversion Strip */}
          <div className="am-explainer-cta-bar">
            <div className="am-explainer-trust">
              <span><CheckCircle2 size={16} aria-hidden="true" /> Start from {dailyRate}</span>
              <span><CheckCircle2 size={16} aria-hidden="true" /> Zero agency retainer</span>
              <span><CheckCircle2 size={16} aria-hidden="true" /> Pause or scale anytime</span>
            </div>
            <button
              type="button"
              className="btn"
              onClick={(e) => onPrimaryAction?.(e)}
            >
              <span>{isAuthenticated ? 'Open Client Dashboard' : `Start From ${dailyRate}`}</span>
              <ArrowRight size={17} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
