// All provider traffic stays on the server. User input can never set a host or a URL.
export const posterPath = (s) =>
  typeof s === "string" && /^\/[A-Za-z0-9_-]{5,80}\.(?:jpg|png)$/.test(s);
export function providerError(status, seconds = 0) {
  const message = [401, 403].includes(status)
    ? "TMDB 授权不可用。"
    : status === 429
      ? "TMDB 请求较多，请稍后重试。"
      : "暂时无法连接 TMDB。";
  return Object.assign(Error(message), { status, retryAfter: seconds });
}
export function tmdbClient(token, { transport = fetch, timeout = 8500 } = {}) {
  return async (path, params = {}) => {
    if (!token) throw providerError(503);
    if (
      !/^(?:search\/(?:movie|tv)|(?:movie|tv)\/\d+(?:\/season\/\d+)?(?:\/images)?)$/.test(
        path,
      )
    )
      throw Error("请求无效。");
    const query = new URLSearchParams(params);
    for (const host of ["api.tmdb.org", "api.themoviedb.org"]) {
      try {
        const res = await transport(
          "https://" + host + "/3/" + path + "?" + query,
          {
            headers: {
              Authorization: "Bearer " + token,
              Accept: "application/json",
            },
            signal: AbortSignal.timeout(timeout),
            redirect: "error",
          },
        );
        if (res.status === 404 && !path.startsWith("search/")) return null;
        if (!res.ok)
          throw providerError(
            res.status,
            Number(res.headers.get("retry-after")) || 30,
          );
        return await res.json();
      } catch (e) {
        if (e.status && e.status < 500) throw e;
        if (host === "api.themoviedb.org") throw providerError(502);
      }
    }
  };
}
export async function downloadPoster(path, transport = fetch) {
  if (!posterPath(path)) throw Error("海报地址无效。");
  const res = await transport("https://image.tmdb.org/t/p/w342" + path, {
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  const type = res.headers.get("content-type")?.split(";")[0];
  if (
    !res.ok ||
    !["image/jpeg", "image/webp", "image/png", "image/avif"].includes(type) ||
    Number(res.headers.get("content-length")) > 2000000
  )
    throw providerError(res.status || 502);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length < 256 || bytes.length > 2000000) throw providerError(502);
  return { bytes, type };
}
