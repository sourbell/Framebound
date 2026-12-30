// Only public portrait thumbnails. Do not forward cookies, redirects,
// arbitrary URLs, HTML or personal metadata to the extension frame.
const maxBytes = 1024 * 1024;
export async function readPoster(url) {
  if (
    typeof url !== "string" ||
    !/^https:\/\/img\d{1,2}\.doubanio\.com\/view\/photo\/s_ratio_poster\/public\/p\d{5,14}\.webp$/.test(
      url,
    )
  )
    throw Error("无效的公开海报编号。");
  const response = await fetch(url, {
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(10000),
  });
  const mime = response.headers.get("content-type")?.split(";")[0];
  if (
    !response.ok ||
    !["image/webp", "image/jpeg"].includes(mime) ||
    Number(response.headers.get("content-length")) > maxBytes
  )
    throw Error("海报不可用。");
  const reader = response.body.getReader();
  let binary = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (binary.length + value.length > maxBytes) {
      await reader.cancel();
      throw Error("海报太大。");
    }
    for (let pos = 0; pos < value.length; pos += 8192)
      binary += String.fromCharCode(...value.subarray(pos, pos + 8192));
  }
  if (!binary) throw Error("海报不可用。");
  return "data:" + mime + ";base64," + btoa(binary);
}
