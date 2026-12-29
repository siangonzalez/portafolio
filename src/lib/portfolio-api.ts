// Consume la API pública del portafolio de Nómada Estudio en el build.
// Si la API no responde (por ejemplo, en desarrollo sin red), se usa una
// muestra local para que el sitio siga funcionando.
import sample from "@/data/portfolio-sample.json";

const API_URL = "https://www.nomadaestudio.digital/api/portfolio";

export type MediaItem = {
  type: "image" | "video";
  publicId: string;
  width: number;
  height: number;
};

export type GalleryProject = {
  id: string;
  name: string;
  client: string;
  sector: string;
  url: string;
  description: string;
  categories: string[];
  youtube: string[];
  cover: string;
  coverIsVideo: boolean;
  media: MediaItem[];
  featured: boolean;
};

// Forma de cada proyecto tal como llega de la API.
type ApiProject = {
  id: string;
  name: string;
  client?: string;
  sector?: string;
  url?: string;
  description?: string;
  categories?: string[];
  youtube?: string[];
  cover?: string;
  featured?: boolean;
  highlight?: boolean;
  media?: { type: string; publicId: string; width: number; height: number; name?: string; duration?: number | null; peaks?: number[] | null }[];
};

// Proyecto de audio (Voz y audio): pistas MP3 en Cloudinary, con la forma de onda ya calculada.
export type AudioTrack = { publicId: string; name: string; duration: number; peaks: number[] };
export type AudioProject = {
  id: string;
  name: string;
  client: string;
  description: string;
  categories: string[];
  featured: boolean;
  cover: string;
  tracks: AudioTrack[];
};

const COVER_NAME = /portada|cover/i;
const AB_NAME = /(antes|despues|después|before|after)/i;
const hasAudio = (p: ApiProject) => (p.media ?? []).some((m) => m.type === "audio");

// Ajusta nombres de categorías para que coincidan con los filtros del sitio.
const CATEGORY_LABELS: Record<string, string> = {
  "Contenido audiovisual": "Video",
  Branding: "Identidad de marca",
};

function normalize(p: ApiProject): GalleryProject {
  const media: MediaItem[] = (p.media ?? []).filter((m) => m.type !== "audio").map((m) => ({
    type: m.type === "video" ? "video" : "image",
    publicId: m.publicId,
    width: m.width,
    height: m.height,
  }));
  const cover = p.cover ?? media[0]?.publicId ?? "";
  return {
    id: p.id,
    name: p.name.trim(),
    client: p.client ?? "",
    sector: p.sector ?? "",
    url: p.url ?? "",
    description: p.description ?? "",
    categories: (p.categories ?? []).map((c) => CATEGORY_LABELS[c] ?? c),
    youtube: p.youtube ?? [],
    cover,
    coverIsVideo: media.find((m) => m.publicId === cover)?.type === "video",
    media,
    featured: Boolean(p.featured || p.highlight),
  };
}

let cache: Promise<ApiProject[]> | null = null;
function loadProjects(): Promise<ApiProject[]> {
  cache ??= (async () => {
    try {
      const res = await fetch(API_URL, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { projects: ApiProject[] };
      return data.projects;
    } catch (error) {
      console.warn(`[portafolio] API no disponible (${String(error)}); uso la muestra local.`);
      return (sample as { projects: ApiProject[] }).projects;
    }
  })();
  return cache;
}

// Galería de fotos y video: los proyectos de audio van aparte (ver getAudioProjects).
export async function getGalleryProjects(): Promise<GalleryProject[]> {
  return (await loadProjects()).filter((p) => !hasAudio(p)).map(normalize).filter((p) => p.media.length || p.youtube.length);
}

export async function getAudioProjects(): Promise<AudioProject[]> {
  const out: AudioProject[] = [];
  for (const p of await loadProjects()) {
    const media = p.media ?? [];
    const tracks = media
      .filter((m) => m.type === "audio" && !AB_NAME.test(m.name ?? ""))
      .map((m) => ({ publicId: m.publicId, name: m.name ?? "", duration: Number(m.duration) || 0, peaks: m.peaks ?? [] }));
    if (!tracks.length) continue;
    const cover = media.find((m) => m.type === "image" && COVER_NAME.test(m.name ?? ""))?.publicId ?? "";
    out.push({
      id: p.id,
      name: p.name.trim(),
      client: p.client ?? "",
      description: (p.description ?? "").split("\n")[0],
      categories: (p.categories ?? []).filter((c) => c !== "IA"),
      featured: Boolean(p.featured),
      cover,
      tracks,
    });
  }
  return out.sort((a, b) => Number(b.featured) - Number(a.featured));
}
