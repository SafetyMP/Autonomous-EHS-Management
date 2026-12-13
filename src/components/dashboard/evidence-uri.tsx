import { safeExternalHttpHref } from "@/lib/safe-http-url";

/** Storage references can use organization-specific schemes. Only web URLs become links. */
export function EvidenceUri({
  uri,
  identifier,
  linkLabel,
  className,
  fallbackClassName,
}: {
  uri: string;
  identifier?: string | null;
  linkLabel?: string;
  className: string;
  fallbackClassName?: string;
}) {
  const href = safeExternalHttpHref(uri);
  if (!href) {
    if (identifier) return <span>{identifier}</span>;
    // Avoid echoing credentials from rejected web links.
    const reference =
      /^https?:/i.test(uri.trimStart()) || /\p{Cc}/u.test(uri) ? "Link unavailable" : uri;
    return <code className={fallbackClassName}>{reference}</code>;
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {identifier || linkLabel || href}
    </a>
  );
}
