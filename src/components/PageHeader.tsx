export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-[32px] leading-tight">{title}</h1>
      {description && <p className="mt-1.5 text-[15px] text-fg-2">{description}</p>}
    </div>
  );
}
