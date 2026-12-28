export default function Quote() {
  return (
    <figure
      className="m-0 px-6 pt-20 md:pt-28 pb-20 md:pb-28 text-center"
      data-screen-label="08 Citacao"
    >
      <blockquote className="m-0 mx-auto max-w-[34ch] font-display font-medium text-[24px] md:text-[32px] leading-[1.35] text-(--ink-2) text-balance">
        Nunca, porém, vendia os livros, que ia empilhando num canto do trapiche,
        sob tijolos, para que os ratos não os roessem.{" "}
        <span className="whitespace-nowrap">Lia-os</span> todos numa ânsia que
        era quase febre.
      </blockquote>
      <figcaption className="mt-7 text-[16px] text-(--ink-3)">
        Jorge Amado, <cite>Capitães da Areia</cite>
      </figcaption>
    </figure>
  );
}
