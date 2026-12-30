// These image hosts return HTTP 418 for an independent website. Keep the
// verified film / season artwork and fall back to the local title card.
export function availableArtwork(url) {
  return Boolean(url) && !/^https:\/\/img\d+\.doubanio\.com\//i.test(url);
}

export function isPath(path) {
  return (
    typeof path === "string" &&
    /^\/[a-zA-Z0-9_-]{5,80}\.(?:png|jpg)$/.test(path)
  );
}
