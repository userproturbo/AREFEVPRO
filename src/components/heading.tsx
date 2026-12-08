export function SectionHeading({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="section-heading">
      <span className="heading-stripes" aria-hidden="true"><i /><i /><i /></span>
      {children}
    </h2>
  );
}
