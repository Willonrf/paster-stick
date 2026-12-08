import Image from "next/image";

/** Foto do artista ou a inicial do nome, sempre no mesmo tamanho (sem CLS). */
export function ArtistAvatar({
  name,
  avatarUrl,
  size = 72,
  priority = false,
}: {
  name: string;
  avatarUrl: string | null;
  size?: number;
  priority?: boolean;
}) {
  const style = { width: size, height: size, fontSize: size * 0.42 };
  if (!avatarUrl) {
    return (
      <span className="artist-avatar" style={style} aria-hidden="true">
        {name.trim().charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    // URL externa informada pelo artista: sem otimização até o upload próprio
    <Image
      src={avatarUrl}
      alt=""
      width={size}
      height={size}
      unoptimized
      priority={priority}
      className="artist-avatar"
      style={style}
    />
  );
}
