"use client";

import { useEffect, useRef, useState } from "react";
import { imageSrc } from "@/lib/cloudinary-loader";
import type { AudioProject, AudioTrack } from "@/lib/portfolio-api";

const CLOUD = "https://res.cloudinary.com/dvmhdtwiq";
const BARS = 80;

const audioSrc = (t: AudioTrack) => `${CLOUD}/video/upload/${t.publicId}.mp3`;

function fmt(s: number) {
  const t = Math.max(0, Math.round(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

function trackLabel(t: AudioTrack, p: AudioProject) {
  const n = t.name.replace(/\.[a-z0-9]+$/i, "").replace(/^\d+[\s_-]*/, "").replace(/[-_]+/g, " ").trim();
  return n || p.name;
}

function Wave({ peaks, className }: { peaks: number[]; className: string }) {
  const rects = Array.from({ length: BARS }, (_, i) => {
    const v = peaks.length ? peaks[Math.floor((i * peaks.length) / BARS)] : 30 + 25 * Math.sin(i * 0.7);
    const h = Math.max(6, v) * 0.4;
    return <rect key={i} x={i * 5} y={20 - h / 2} width={3} height={h} rx={1.5} />;
  });
  return (
    <svg viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden className={`absolute inset-0 h-full w-full ${className}`}>
      {rects}
    </svg>
  );
}

type Now = { k: number; t: number };

// Lista de proyectos de audio con un solo reproductor compartido: al dar play a uno se detiene el anterior.
export function AudioList({ projects }: { projects: AudioProject[] }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [now, setNow] = useState<Now | null>(null);
  const [sel, setSel] = useState<Record<number, number>>({});
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState({ time: 0, dur: 0 });

  useEffect(() => {
    const a = new Audio();
    a.preload = "none";
    const tick = () => setPos({ time: a.currentTime, dur: a.duration || 0 });
    a.addEventListener("timeupdate", tick);
    a.addEventListener("loadedmetadata", tick);
    a.addEventListener("play", () => setPlaying(true));
    a.addEventListener("pause", () => setPlaying(false));
    a.addEventListener("ended", () => setPlaying(false));
    audio.current = a;
    return () => a.pause();
  }, []);

  function load(k: number, t: number, at = 0) {
    const a = audio.current;
    if (!a) return;
    setNow({ k, t });
    setPos({ time: 0, dur: projects[k].tracks[t].duration });
    a.src = audioSrc(projects[k].tracks[t]);
    if (at) a.addEventListener("loadedmetadata", () => (a.currentTime = at * a.duration), { once: true });
    a.play().catch(() => {});
  }

  function toggle(k: number) {
    const a = audio.current;
    const t = sel[k] ?? 0;
    if (!a) return;
    if (now && now.k === k && now.t === t) {
      if (a.paused) a.play().catch(() => {});
      else a.pause();
    } else load(k, t);
  }

  function seek(k: number, e: React.MouseEvent<HTMLDivElement>) {
    const a = audio.current;
    const t = sel[k] ?? 0;
    const r = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    if (a && now && now.k === k && now.t === t && a.duration) {
      a.currentTime = f * a.duration;
      a.play().catch(() => {});
    } else load(k, t, f);
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {projects.map((p, k) => {
        const t = sel[k] ?? 0;
        const track = p.tracks[t];
        const active = now?.k === k && now.t === t;
        const frac = active && pos.dur ? pos.time / pos.dur : 0;
        const meta = [p.client, ...p.categories].filter(Boolean).join(" · ");
        return (
          <article
            key={p.id}
            className={`grid grid-cols-[84px_1fr] items-start gap-4 rounded-xl border bg-deep p-4 ${p.featured ? "border-mid" : "border-white/10"}`}
          >
            {p.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageSrc(p.cover, 200)} alt="" loading="lazy" className="h-[84px] w-[84px] rounded-lg object-cover" />
            ) : (
              <div className="h-[84px] w-[84px] rounded-lg bg-navy" />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => toggle(k)}
                  aria-label={`${active && playing ? "Pausar" : "Reproducir"} ${p.name}`}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-mid text-white hover:bg-white hover:text-navy"
                >
                  <svg viewBox="0 0 16 16" className="h-4 w-4 fill-current" aria-hidden>
                    {active && playing ? <path d="M4 2h3v12H4zM9 2h3v12H9z" /> : <path d="M4 2.5v11l9-5.5z" />}
                  </svg>
                </button>
                <div className="min-w-0">
                  <h3 className="truncate font-display text-lg font-bold text-white">{p.name}</h3>
                  {meta && <p className="truncate text-xs text-muted">{meta}</p>}
                </div>
              </div>
              <div className="relative mt-3 h-10 cursor-pointer" onClick={(e) => seek(k, e)}>
                <Wave peaks={track.peaks} className="fill-white/20" />
                <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - frac * 100}% 0 0)` }}>
                  <Wave peaks={track.peaks} className="fill-muted" />
                </div>
              </div>
              <p className="mt-1 text-xs tabular-nums text-ice/60">
                {fmt(active ? pos.time : 0)} / {fmt(active && pos.dur ? pos.dur : track.duration)}
              </p>
              {p.tracks.length > 1 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {p.tracks.map((q, i) => (
                    <button
                      key={q.publicId}
                      type="button"
                      aria-pressed={i === t}
                      onClick={() => {
                        setSel((s) => ({ ...s, [k]: i }));
                        load(k, i);
                      }}
                      className={`rounded-full border px-2.5 py-0.5 text-xs ${i === t ? "border-muted text-white" : "border-white/15 text-ice/70 hover:text-white"}`}
                    >
                      {i + 1}. {trackLabel(q, p)}
                    </button>
                  ))}
                </div>
              )}
              {p.description && <p className="mt-2 text-sm text-ice/75">{p.description}</p>}
            </div>
          </article>
        );
      })}
    </div>
  );
}
