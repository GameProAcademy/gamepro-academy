import { mapArt, type MapId } from '../../lib/cs2/assets';

/** Map artwork as a darkened, masked backdrop. Decorative only. */
export function MapScene({
  map,
  className = '',
  strength = 0.55,
}: {
  map: MapId;
  className?: string;
  strength?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      <img
        src={mapArt(map)}
        alt=""
        width={960}
        height={540}
        decoding="async"
        className="h-full w-full object-cover"
        style={{ opacity: strength }}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-ink/30" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-ink/40" />
    </div>
  );
}
