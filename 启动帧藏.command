#!/bin/zsh
set -eu
cd -- "${0:A:h}"

if /usr/bin/curl --silent --max-time 2 --fail http://127.0.0.1:4317/ | /usr/bin/grep -q '帧藏 · 家庭版'; then
  print '帧藏已启动。请在浏览器中打开 http://127.0.0.1:4317/'
  exit 0
fi
if [[ ! -d node_modules ]]; then
  print '还没有安装依赖。请先在项目根目录运行 npm ci。'
  exit 1
fi
print '正在启动帧藏家庭版。使用时请保留这个窗口；按 Control-C 可以停止。'
if ! command -v npm >/dev/null && [[ -x /opt/homebrew/bin/fnm ]]; then
  exec /opt/homebrew/bin/fnm exec --using=22.22.2 npm run family
fi
exec npm run family
