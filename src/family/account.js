// A profile link supplies an identifier, never an upstream request URL.
export function accountId(input) {
  const value = typeof input === "string" ? input.trim() : "";
  const url =
    /^https?:\/\/(?:(?:www|movie|m)\.)?douban\.com\/people\/([A-Za-z0-9_.-]+)(?:\/(?:collect|wish)?)?\/?(?:[?#].*)?$/i.exec(
      value,
    );
  const id = url?.[1] ?? value;
  if (!/^(?=.*[A-Za-z0-9])[A-Za-z0-9_.-]{1,64}$/.test(id))
    throw Error("请输入豆瓣 ID 或个人主页链接，不是昵称。");
  return id;
}
