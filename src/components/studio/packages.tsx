import { FRAME_OPTIONS, getFrame, PRODUCT, quoteOrder, type OrderSelection } from "@/lib/product";
import { usd } from "@/lib/studio-flow";

export function Packages({ value, change, next }: {
  value: OrderSelection; change: (patch: Partial<OrderSelection>) => void; next: () => void;
}) {
  const quote = quoteOrder(value);
  return <>
    {!value.digitalOnly && <>
      <fieldset>
        <legend>Frame finish</legend>
        <div className="st-finishes">{FRAME_OPTIONS.map(f => <label key={f.id}>
          <input type="radio" name="frame" value={f.id} checked={value.frame === f.id}
            onChange={() => change({ frame: f.id })} />
          <span className="st-swatch" data-frame={f.id} />{f.name}
        </label>)}</div>
      </fieldset>
      <fieldset className="st-pack">
        <legend>Quantity</legend>
        <label><input type="radio" name="quantity" checked={value.pack === "single"}
          onChange={() => change({ pack: "single" })} />
          <span>One {PRODUCT.sizeLabel} frame</span><strong>{usd(PRODUCT.basePriceCents)}</strong></label>
        <label><input type="radio" name="quantity" checked={value.pack === "two_pack"}
          onChange={() => change({ pack: "two_pack" })} />
          <span>Two matching frames<small>The second is {usd(PRODUCT.twoPackPriceCents - PRODUCT.basePriceCents)}. Same image, one address.</small></span>
          <strong>{usd(PRODUCT.twoPackPriceCents)}</strong></label>
        <label><input type="checkbox" checked={value.digitalBump}
          onChange={e => change({ digitalBump: e.target.checked })} />
          <span>Add the digital file</span><strong>+{usd(PRODUCT.digitalBumpCents)}</strong></label>
      </fieldset>
      <small>Free U.S. shipping. Sales tax isn’t simulated.</small>
    </>}
    {value.digitalOnly && <p>One high-resolution file. No frame or shipping.</p>}
    <div className="st-action">
      <button className="st-cta" onClick={next}>Review test order <span aria-live="polite">{usd(quote.amountCents)}</span></button>
    </div>
    {value.digitalOnly
      ? <button className="st-link" onClick={() => change({ digitalOnly: false })}>Back to frames</button>
      : <details><summary>Need a gift without shipping?</summary>
        <button className="st-link" onClick={() => change({ digitalOnly: true })}>Try the digital file only for {usd(PRODUCT.hiddenDigitalOnlyPriceCents)}</button>
      </details>}
  </>;
}

export function Receipt({ value }: { value: OrderSelection }) {
  const quote = quoteOrder(value);
  return <dl className="st-receipt">
    {quote.lines.map(line => <div key={line.id}><dt>{line.name}</dt><dd>{usd(line.unitAmountCents * line.quantity)}</dd></div>)}
    {quote.frameCount > 0 && <>
      <div><dt>Frame finish</dt><dd>{getFrame(value.frame).name}</dd></div>
      <div><dt>U.S. shipping to one address</dt><dd>Free</dd></div>
    </>}
    <div><dt>Test total before tax</dt><dd>{usd(quote.amountCents)}</dd></div>
  </dl>;
}
