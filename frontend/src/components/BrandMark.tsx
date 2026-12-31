type BrandMarkProps = { className?: string };

export default function BrandMark({ className = 'h-10 w-10' }: BrandMarkProps) {
  return <img src="/saptech-logo.png" alt="" aria-hidden="true" className={`object-contain ${className}`} />;
}
