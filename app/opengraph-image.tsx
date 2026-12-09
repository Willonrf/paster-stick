import { ImageResponse } from "next/og";

// Imagem padrão ao compartilhar o site (produto e artista usam a própria)
export const alt = "Paster Stick: adesivos de artistas independentes";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "80px",
        background: "#4C1D95",
        color: "#FFFFFF",
      }}
    >
      <div style={{ fontSize: 44, color: "#FACC15", fontWeight: 700 }}>
        Paster Stick
      </div>
      <div style={{ fontSize: 76, fontWeight: 700, marginTop: 24 }}>
        Na era da IA, o que é humano vale ainda mais.
      </div>
      <div style={{ fontSize: 36, marginTop: 32, color: "#E4DDF7" }}>
        Adesivos de artistas independentes
      </div>
    </div>,
    size,
  );
}
