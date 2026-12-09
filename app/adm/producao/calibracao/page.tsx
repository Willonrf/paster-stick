import type { Metadata } from "next";
import Link from "next/link";
import { calibrationCutSvg, calibrationPrintSvg } from "@/modules/production";
import { guardArea } from "../../../_lib/guard";
import { PrintButton } from "./print-button";

export const metadata: Metadata = {
  title: "Folha de calibração | Paster Stick",
};

const dataUrl = (svg: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/**
 * Etapa 12: teste do equipamento antes dos lotes de impressão. A folha e o
 * arquivo de corte saem do mesmo desenho (mesma origem, em milímetros).
 */
export default async function CalibrationPage() {
  await guardArea("adm", "/adm/producao/calibracao");
  return (
    <div className="stack-lg">
      <nav aria-label="Navegação estrutural" className="breadcrumb">
        <Link href="/adm/producao">Produção</Link>
      </nav>
      <h1>Folha de calibração</h1>
      <p className="lead">
        Teste da impressora, da laminadora e da ScanNCut antes de montar os
        lotes de impressão. Anote os resultados e registre no AGENTS.md (etapa
        12).
      </p>

      <section className="card stack" aria-labelledby="roteiro">
        <h2 id="roteiro">Roteiro</h2>
        <ol className="stack">
          <li>
            <strong>Imprima</strong> na Epson L3250, em cada mídia (vinil fosco,
            brilho e holográfico), com escala <em>Tamanho real</em> ou 100% e
            sem “Ajustar à página”. Anote o tipo de papel e a qualidade
            escolhidos no driver.
          </li>
          <li>
            <strong>Escala</strong>: meça as duas réguas de 100 mm. Diferença
            maior que 0,5 mm = escala errada no diálogo de impressão.
          </li>
          <li>
            <strong>Margem real</strong>: das molduras tracejadas a 3, 5 e 8 mm
            da borda, anote a menor que saiu inteira em cada lado.
          </li>
          <li>
            <strong>Lamine</strong> a folha (BOPP brilho ou fosco) e veja se as
            marcas de registro nos cantos continuam nítidas, sem reflexo.
          </li>
          <li>
            <strong>Corte</strong>: importe o arquivo de corte no
            CanvasWorkspace, use o “Imprimir e cortar” (ou leia as marcas com o
            scanner da SDX125) e corte. Anote se as marcas foram lidas e o
            desvio do corte em relação à linha branca (a sangria rosa de 2 mm
            precisa cobrir o desvio).
          </li>
          <li>
            Anote <strong>lâmina, pressão e velocidade</strong> que cortaram bem
            cada mídia laminada.
          </li>
        </ol>
        <div className="actions-row">
          <PrintButton />
          <a
            className="btn btn-outline"
            href={dataUrl(calibrationCutSvg())}
            download="paster-stick-calibracao-corte.svg"
          >
            Baixar arquivo de corte (SVG)
          </a>
          <a
            className="btn btn-outline"
            href={dataUrl(calibrationPrintSvg())}
            download="paster-stick-calibracao-impressao.svg"
          >
            Baixar folha (SVG)
          </a>
        </div>
      </section>

      <figure className="print-sheet" aria-label="Prévia da folha A4">
        <div dangerouslySetInnerHTML={{ __html: calibrationPrintSvg() }} />
      </figure>
    </div>
  );
}
