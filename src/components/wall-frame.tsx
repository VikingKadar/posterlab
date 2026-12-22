import Image from "next/image";

export type FrameColor = "black" | "natural_oak";

type Props = {
  src: string;
  alt: string;
  frame: FrameColor;
  width: number;
  eager?: boolean;
  customerImage?: boolean;
  children?: React.ReactNode;
};

export function WallFrame({ src, alt, frame, width, eager, customerImage, children }: Props) {
  return (
    <div className="relative flex justify-center bg-wall pb-14 pt-5">
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-7 border-t-[6px] border-linen bg-[#B99F7F]" />
      <div className="frame relative" data-frame={frame} style={{ width }}>
        <div className="moulding transition-colors duration-150 motion-reduce:transition-none">
          <Image
            src={src}
            alt={alt}
            width={876}
            height={1168}
            sizes={`${width}px`}
            unoptimized={customerImage}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : "auto"}
            className={customerImage ? "ph-no-capture" : undefined}
          />
        </div>
      </div>
      {children}
    </div>
  );
}
