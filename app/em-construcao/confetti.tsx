"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

// Decorativo: carrega só no navegador, fora do bundle pré-carregado pelos links da home
const ReactConfetti = dynamic(() => import("react-confetti"), { ssr: false });

export default function Confetti() {
  const [size, setSize] = useState<{ width: number; height: number }>();

  useEffect(() => {
    const update = () =>
      setSize({ width: window.innerWidth, height: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  if (!size) return null;

  return (
    <ReactConfetti
      {...size}
      recycle={false}
      numberOfPieces={400}
      colors={["#6D28D9", "#4C1D95", "#FACC15", "#EC4899"]}
      style={{ position: "fixed" }}
    />
  );
}
