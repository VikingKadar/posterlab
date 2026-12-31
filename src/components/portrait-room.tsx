"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";
import { getFrame, type FrameId } from "@/lib/product";
import { dimensionLabel, ORDER_WIDTH, PRINT_WIDTHS, WALL_HEIGHT, WALL_WIDTH, wallScale, type PrintWidth } from "./portrait-scale";
import css from "./portrait-room.module.css";

// Drawn at 10 units per inch. The 600-unit tabletop stays fixed under every size.
function Console() {
  return (
    <svg className={css.console} aria-hidden="true" focusable="false" viewBox={`0 0 ${WALL_WIDTH * 10} ${WALL_HEIGHT * 10}`}>
      <path d="M0 0H224L82 410H0Z" fill="var(--color-paper)" opacity=".18" />
      <path d="M238 0H312L170 410H96Z" fill="var(--color-paper)" opacity=".18" />
      <g fill="#60402c">
        <path d="M92 416H668V506H92Z M105 506H123L122 520H106Z M637 506H655L654 520H638Z" />
        <path d="M80 410H680V420H80Z" fill="#94674a" />
        <path d="M80 410H680V413H80Z" fill="#b9926d" />
        {[98, 287, 476].map((x) => (
          <g key={x} transform={`translate(${x} 426)`}>
            <path d="M0 0H186V74H0Z" fill="#8b6042" />
            {Array.from({ length: 22 }, (_, n) => (
              <path key={n} d={`M${7 + 8 * n} 0v74`} stroke="#725038" strokeWidth="2" />
            ))}
            <path d="M0 0H186V4H0Z" opacity=".5" />
            <path d="M64 16H122" stroke="#573824" strokeWidth="6" />
            <path d="M64 14H122" stroke="#cda877" strokeWidth="4" />
          </g>
        ))}
      </g>
      <g>
        <path d="M154 332H161V405H154Z M129 404H186V410H129Z" fill="#927143" />
        <path d="M114 255H201L224 334H91Z" fill="#faf6e9" />
        <path d="M186 255H201L224 334H198Z" fill="#dcd1bc" />
        <path d="M91 334H224L223 330H92Z" fill="#c6bda8" />
      </g>
      <g>
        <path d="M528 396H652V410H528Z" fill="var(--color-ink-hover)" />
        <path d="M537 388H654V397H537Z" fill="var(--color-paper)" />
        <path d="M533 377H641V388H533Z" fill="var(--color-burgundy)" />
        <path d="M551 388V397M557 388V397" stroke="var(--color-rule)" strokeWidth="2" />
        <path d="M550 353H624Q618 377 587 377T550 353" fill="#a8987e" />
        <path d="M550 353H604Q601 377 580 376Q556 374 550 353" fill="#f3edde" />
      </g>
    </svg>
  );
}

type Props = {
  children: ReactNode;
  frame: FrameId;
  digitalOnly?: boolean;
  width: PrintWidth;
  onSize: (width: PrintWidth) => void;
  room: boolean;
  onView: (room: boolean) => void;
  disabled: boolean;
};

export function PortraitRoom({ children, frame, digitalOnly, width, onSize, room, onView, disabled }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const enlarged = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  function showDetails() {
    const source = stage.current?.querySelector("img");
    const canvas = surface.current;
    if (!source?.complete || !source.naturalWidth || !canvas) return;
    // Magnify only the exact, already watermarked pixels. No second request or original URL.
    canvas.width = source.naturalWidth;
    canvas.height = source.naturalHeight;
    canvas.setAttribute("aria-label", source.alt + ", enlarged");
    canvas.getContext("2d")?.drawImage(source, 0, 0);
    enlarged.current?.showModal();
  }
  const { outerWidthPercent, mouldingPercent } = wallScale(width);
  const inRoom = room && !digitalOnly;
  const measure = dimensionLabel(width);
  return (
    <div className={css.viewer}>
      {!digitalOnly && (
        <fieldset className={css.tabs} disabled={disabled}>
          <legend className="sr-only">Portrait view</legend>
          {[false, true].map((value) => (
            <label key={String(value)}>
              <input type="radio" name="portrait-view" className="sr-only" checked={room === value}
                onChange={() => onView(value)} />
              {value ? "Compare sizes" : "Close-up"}
            </label>
          ))}
        </fieldset>
      )}
      <div className={css.stage} ref={stage} data-room={inRoom} style={{ aspectRatio: `${WALL_WIDTH} / ${WALL_HEIGHT}` }}>
        {inRoom && <Console />}
        <div className={`${css.art} ${digitalOnly ? "" : "frame"}`}
          data-frame={digitalOnly ? undefined : frame}
          style={{ "--outer": `${outerWidthPercent}%`, "--profile": `${mouldingPercent}cqw` } as CSSProperties}>
          <div className={digitalOnly ? undefined : "moulding"}>{children}</div>
        </div>
        {!inRoom && <button className={css.zoom} type="button" onClick={showDetails}
          aria-label="Enlarge portrait" aria-haspopup="dialog">
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M6 10h8M10 6v8"/>
          </svg>
        </button>}
      </div>
      <dialog ref={enlarged} className={css.detail} aria-label="Enlarged preview"
        onClose={() => { if (surface.current) surface.current.width = 0; }}>
        <canvas className="ph-no-capture" ref={surface} role="img"/>
        <button type="button" onClick={() => enlarged.current?.close()}>Close preview</button>
      </dialog>
      {inRoom && (
        <fieldset disabled={disabled} className={css.sizes}>
          <legend className="sr-only">Compare print sizes in inches</legend>
          {PRINT_WIDTHS.map((size) => (
            <label key={size}>
              <input type="radio" name="wall-size" className="sr-only" value={size}
                checked={width === size} onChange={() => onSize(size)} />
              {dimensionLabel(size)}
              {size !== ORDER_WIDTH && <span className="sr-only">, comparison only</span>}
            </label>
          ))}
        </fieldset>
      )}
      {inRoom && <p className="mt-1 text-small text-umber">60″ console for scale. Only 12 × 16″ is available.</p>}
      <span className="sr-only" role="status">
        {digitalOnly ? "Digital file, no frame" : `${measure} in ${getFrame(frame).name}, ${inRoom ? "on the wall" : "close-up"}`}
      </span>
    </div>
  );
}
