import type { ReactNode } from "react";
import LiquidReveal from "./LiquidReveal";

type Props = {
  eyebrow: string;
  title: ReactNode;
  lede?: ReactNode;
  children?: ReactNode;
  /** Photograph revealed when the cursor stirs the liquid. */
  image?: string;
};

/** Dark opening band for inner pages. The site navigation floats over it. */
export default function PageHero({ eyebrow, title, lede, children, image }: Props) {
  return (
    <header className="s-pagehero on-dark">
      <div className="s-pagehero__grid" aria-hidden="true" />
      {image && <LiquidReveal className="s-pagehero__liquid" images={[image]} />}
      <img className="s-pagehero__mark" src="/brand/bits-blue.png" alt="" width={520} height={520} />
      <div className="s-container s-pagehero__inner">
        <p className="s-eyebrow">{eyebrow}</p>
        <h1 className="s-display s-pagehero__title">{title}</h1>
        {lede && <p className="s-lede">{lede}</p>}
        {children}
      </div>
    </header>
  );
}
