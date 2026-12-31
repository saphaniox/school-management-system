export default function PersonAvatar({
  name,
  photoUrl,
  className = 'h-9 w-9',
}: {
  name: string;
  photoUrl: string | null;
  className?: string;
}) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return (
    <div className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary-100 text-sm font-semibold text-primary-700 dark:bg-primary-900/40 dark:text-primary-300 ${className}`}>
      {photoUrl ? <img src={photoUrl} alt={`${name} profile`} className="h-full w-full object-cover" /> : initials}
    </div>
  );
}
