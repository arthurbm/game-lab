import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

const SETTLE_MS = 1200;
/** Abertura imperceptível, só para a cena ter o que redesenhar. */
const NUDGE = 0.004;

/**
 * Imagem da cena para a impressão. O WebGL descarta o quadro depois de
 * exibi-lo, então a cópia sai na mesma tarefa em que ele é desenhado: um
 * empurrão em `explode` força um quadro novo, e `onFrame` o copia.
 */
export const useCanvasSnapshot = (
  container: RefObject<HTMLElement | null>,
  /** Muda quando o desenho muda: a imagem antiga deixa de valer. */
  key: string
) => {
  const [image, setImage] = useState<{ key: string; url: string } | null>(null);
  const [explode, setExplode] = useState(0);
  const pending = useRef<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setExplode((value) => (value === 0 ? NUDGE : 0));
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [key]);

  // Só o empurrão arma a cópia, e não a montagem: antes dele o modelo pode não
  // ter carregado, e um quadro sem mudança já foi descartado.
  const armedBy = useRef(explode);
  useEffect(() => {
    if (armedBy.current === explode) {
      return;
    }
    armedBy.current = explode;
    pending.current = key;
  }, [explode, key]);

  const onFrame = useCallback(() => {
    const armed = pending.current;
    if (armed === null) {
      return;
    }
    // Microtarefa: roda logo depois do desenho, antes de o quadro ser exibido.
    queueMicrotask(() => {
      const canvas = container.current?.querySelector("canvas");
      if (!canvas || pending.current !== armed) {
        return;
      }
      pending.current = null;
      setImage({ key: armed, url: canvas.toDataURL("image/png") });
    });
  }, [container]);

  return { url: image?.key === key ? image.url : null, explode, onFrame };
};
