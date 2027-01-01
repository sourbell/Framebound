import english from "./locales/en.json" with { type: "json" };
import traditional from "./locales/zh-TW.json" with { type: "json" };
import { formatMessage } from "./language.js";

// Only UI copy goes through this function. Data keys, text entered by the
// viewer, review previews, and titles are not translated. Some shared models
// also expose preformatted labels, which we handle as complete units below.
export function createTranslator(locale) {
  if (locale === "zh-CN") return formatMessage;
  const en = locale === "en";
  const messages = en ? english : traditional;
  const month = new Intl.DateTimeFormat("en", {
    month: "short",
    timeZone: "UTC",
  });
  const monthName = (m) => month.format(Date.UTC(2000, Number(m) - 1, 1));
  function label(key) {
    if (Object.hasOwn(messages, key)) return messages[key];
    if (!/\p{Script=Han}/u.test(key)) return key;
    let m;
    if ((m = /^豆瓣暂时无法读取（(\d+)），请稍后再试。$/.exec(key)))
      return tr("豆瓣暂时无法读取（{0}），请稍后再试。", m[1]);
    if ((m = /^请检查第 (\d+) 条的豆瓣编号、片名和观看日期。$/.exec(key)))
      return tr("请检查第 {0} 条的豆瓣编号、片名和观看日期。", m[1]);
    if ((m = /^此编号已经关联《(.+)》(.*)。$/.exec(key)))
      return tr("此编号已经关联《{0}》{1}。", m[1], tr(m[2]));
    if ((m = /^这条记录标注为 (.+)，请先切换到对应季。$/.exec(key)))
      return tr("这条记录标注为 {0}，请先切换到对应季。", tr(m[1]));
    if ((m = /^(\d{4}) 年代$/.exec(key))) return tr("{0} 年代", m[1]);
    if ((m = /^(\d{4}) 年$/.exec(key))) return en ? m[1] : key;
    if ((m = /^(\d{4}) 版$/.exec(key))) return tr("{0} 版", m[1]);
    if ((m = /^(\d{4}\.\d\d) 看过$/.exec(key))) return tr("{0} 看过", m[1]);
    if ((m = /^([1-9]|1[0-2]) 月(?: (\d+) 日)?$/.exec(key)))
      return en ? monthName(m[1]) + (m[2] ? " " + m[2] : "") : key;
    if ((m = /^(\d+ — \d+) 名$/.exec(key))) return en ? m[1] : key;
    if ((m = /^(并列)?第 (\d+) 名$/.exec(key)))
      return tr(m[1] ? "并列第 {0} 名" : "第 {0} 名", m[2]);
    if ((m = /^第 (\d+) 次观看$/.exec(key))) return tr("第 {0} 次观看", m[1]);
    if ((m = /^第 (\d+) 届$/.exec(key))) return tr("第 {0} 届", m[1]);
    if ((m = /^(\d[\d,]*) (部|套|季|条)$/.exec(key))) {
      if (en && m[1] === "1")
        return { 部: "1 film", 套: "1 set", 季: "1 season", 条: "1 entry" }[
          m[2]
        ];
      return tr("{0} " + m[2], m[1]);
    }
    if (
      (m =
        /^(套内|CC 套装|BFI 影评人|BFI 导演|学院赏|百想|滚石) (#?\d+.*)$/.exec(
          key,
        ))
    )
      return tr(m[1]) + " " + tr(m[2]);
    if ((m = /^(BFI 2022|BFI) (影评人榜?|导演榜?)$/.exec(key)))
      return m[1] + " " + tr(m[2]);
    if ((m = /^(学院赏|百想) 第 (\d+) 届 (获奖|提名)(.*)$/.exec(key)))
      return tr(m[1]) + " " + tr("第 {0} 届 {1}", m[2], tr(m[3])) + m[4];
    if ((m = /^已看 (.+)$/.exec(key))) return tr("已看 {0}", tr(m[1]));
    if ((m = /^看到第 (\d+) 集$/.exec(key))) return tr("看到第 {0} 集", m[1]);
    if ((m = /^已读取 (\d+) 条「看过」、(\d+) 条「想看」$/.exec(key)))
      return tr("已读取 {0} 条「看过」、{1} 条「想看」", m[1], m[2]);
    if (
      (m =
        /^「(想看|看过)」(电影|剧集)?(?: · )?第 ([\d /]+) 页，已读 ([\d /]+) 条$/.exec(
          key,
        ))
    )
      return [tr(m[1]), tr(m[2]), tr("第 {0} 页，已读 {1} 条", m[3], m[4])]
        .filter(Boolean)
        .join(" · ");
    for (const sep of ["  /  ", " · ", " ∩ ", " / "]) {
      if (key.includes(sep))
        return key
          .split(sep)
          .map((part) => tr(part))
          .join(sep);
    }
    return key;
  }
  function tr(message, ...values) {
    if (typeof message !== "string" || !message) return message;
    const key = message.trim().replace(/\s+/gu, " ");
    if (!key) return message;
    const value = label(key);
    if (!value) return "";
    return (
      (message.startsWith(" ") ? " " : "") +
      formatMessage(value, ...values) +
      (message.endsWith(" ") ? " " : "")
    );
  }
  return tr;
}
