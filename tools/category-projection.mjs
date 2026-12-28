// Shared by the Criterion and Sight and Sound builds. Keep this projection
// keyed by verified movie pairs, never by a fuzzy title or a series ID.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { closeSync, openSync } from 'node:fs'

// Snapshot publication date, not the date the generator happens to run.
export const asOf = '2024-12-05'
export const source = 'https://huggingface.co/datasets/ada-datadruids/full_tmdb_movies_dataset/resolve/13ba9f3a87c60eaa07b235e1cfd2e16cc1c9105c/TMDB_movie_dataset_v11.csv'
export const genres = {
  Action: '动作', Adventure: '冒险', Animation: '动画', Comedy: '喜剧',
  Crime: '犯罪', Documentary: '纪录片', Drama: '剧情', Family: '家庭',
  Fantasy: '奇幻', History: '历史', Horror: '恐怖', Music: '音乐',
  Mystery: '悬疑', Romance: '爱情', 'Science Fiction': '科幻', 'TV Movie': '电视电影',
  Thriller: '惊悚', War: '战争', Western: '西部',
}
export const countries = {
  Albania: '阿尔巴尼亚', Algeria: '阿尔及利亚', Angola: '安哥拉',
  Argentina: '阿根廷', Australia: '澳大利亚', Austria: '奥地利',
  Bangladesh: '孟加拉国', Belgium: '比利时', Brazil: '巴西', 'Burkina Faso': '布基纳法索',
  Cameroon: '喀麦隆', Canada: '加拿大', Chile: '智利', China: '中国大陆', Congo: '刚果（布）',
  "Cote D'Ivoire": '科特迪瓦', Cuba: '古巴', 'Czech Republic': '捷克',
  Czechoslovakia: '捷克斯洛伐克', Denmark: '丹麦', Egypt: '埃及', Ethiopia: '埃塞俄比亚',
  Finland: '芬兰', France: '法国', Germany: '德国', Ghana: '加纳',
  Greece: '希腊', Guatemala: '危地马拉', 'Guinea-Bissau': '几内亚比绍',
  'Hong Kong': '中国香港', Hungary: '匈牙利', Iceland: '冰岛', India: '印度',
  Indonesia: '印度尼西亚', Iran: '伊朗', Ireland: '爱尔兰', Italy: '意大利',
  Jamaica: '牙买加', Japan: '日本', Kazakhstan: '哈萨克斯坦', Latvia: '拉脱维亚', Lebanon: '黎巴嫩',
  Lesotho: '莱索托', Luxembourg: '卢森堡', Macedonia: '北马其顿',
  'Republic of Macedonia': '北马其顿', Mauritania: '毛里塔尼亚', Mexico: '墨西哥',
  Monaco: '摩纳哥', Morocco: '摩洛哥', Netherlands: '荷兰', 'New Zealand': '新西兰',
  Nicaragua: '尼加拉瓜', Nigeria: '尼日利亚', Norway: '挪威', Peru: '秘鲁',
  Philippines: '菲律宾', Poland: '波兰', Portugal: '葡萄牙', Qatar: '卡塔尔',
  Romania: '罗马尼亚', Russia: '俄罗斯', Senegal: '塞内加尔', 'Solomon Islands': '所罗门群岛',
  'South Africa': '南非', 'South Korea': '韩国', 'Soviet Union': '苏联',
  Spain: '西班牙', Sweden: '瑞典', Switzerland: '瑞士', Taiwan: '中国台湾',
  Thailand: '泰国', Tunisia: '突尼斯', Turkey: '土耳其', Ukraine: '乌克兰',
  'United Kingdom': '英国', 'United States': '美国', 'United States of America': '美国',
  Venezuela: '委内瑞拉', 'West Germany': '西德', Yugoslavia: '南斯拉夫',
}

export function translate(raw, table) {
  return (raw || '').split(',').map(s => s.trim()).filter(Boolean).map(s => {
    assert(Object.hasOwn(table, s), 'Unreviewed category: ' + s)
    return table[s]
  })
}
export const unique = list => [...new Set(list)]

// Project only known IMDb + TMDB movie pairs. In particular, a music video's
// IMDb ID may have been assigned to a different compilation in a TMDB dump.
export function project(path, targets) {
  const wanted = Object.fromEntries([...targets].filter(([, v]) => v.tmdb).map(([id, v]) => [id, String(v.tmdb)]))
  const fd = path === '-' ? 0 : openSync(path, 'r')
  try {
    const projection = execFileSync('python3', ['-c', `
import csv, io, json, sys
wanted = json.loads(sys.argv[1])
reader = csv.reader(io.TextIOWrapper(sys.stdin.buffer, encoding='utf-8-sig', newline=''), strict=True)
header = next(reader)
imdb, tmdb, genre, country, poster, runtime = [header.index(k) for k in ('imdb_id','id','genres','production_countries','poster_path','runtime')]
rows = []
for row in reader:
    if row and wanted.get(row[imdb]) == row[tmdb]:
        rows.append([row[imdb], row[genre], row[country], row[poster], row[runtime]])
print(json.dumps(rows))
`, JSON.stringify(wanted)], { stdio: [fd, 'pipe', 'inherit'], encoding: 'utf8' })
    return JSON.parse(projection)
  } finally {
    if (fd !== 0) closeSync(fd)
  }
}

export const isPoster = value => /^\/[a-zA-Z0-9]+\.jpg$/.test(value)
