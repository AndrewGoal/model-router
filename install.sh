#!/usr/bin/env bash
# model-router 一键安装（Linux / macOS / Windows Git Bash）
# 用法:
#   ./install.sh                安装为系统服务并启动
#   ./install.sh --no-service   只复制文件到标准位置，不注册服务
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="$(find "$SCRIPT_DIR" -name router.js -path '*/router.js' | head -1)"
[[ -z "$SRC" ]] && { echo "在源码目录里找不到 router.js"; exit 1; }
[[ -f "$SCRIPT_DIR/config.example.json" ]] || CONFIG_SRC="$SCRIPT_DIR/config.example.json"

case "$(uname -s)" in
  Linux)
    BIN_DIR="$HOME/.local/share/model-router"
    CFG_DIR="$HOME/.config/model-router"
    install -m 644 "$SRC" "$BIN_DIR/router.js" 2>/dev/null || cp "$SRC" "$BIN_DIR/router.js"
    chmod +x "$BIN_DIR/router.js" 2>/dev/null || true
    mkdir -p "$CFG_DIR" "$BIN_DIR"
    install -m 644 "$SRC" "$BIN_DIR/router.js"
    if [[ -f "$CONFIG_SRC" && ! -f "$CFG_DIR/config.json" ]]; then
      cp "$CONFIG_SRC" "$CFG_DIR/config.json"
      echo "已生成 $CFG_DIR/config.json —— 请填入真实 API 密钥"
    fi
    if [[ "${1:-}" != "--no-service" ]] && command -v systemctl >/dev/null 2>&1; then
      sed "s|%h|$HOME|g" "$SCRIPT_DIR/systemd/model-router.service" \
        | sed "s|/usr/bin/node|$(command -v node)|" > "$HOME/.config/systemd/user/model-router.service"
      systemctl --user daemon-reload
      systemctl --user enable --now model-router.service
      echo "systemd 用户服务已启动：systemctl --user status model-router"
    fi
    ;;
  Darwin)
    BIN_DIR="$HOME/.local/share/model-router"
    CFG_DIR="$HOME/.config/model-router"
    mkdir -p "$BIN_DIR" "$CFG_DIR"
    install -m 644 "$SRC" "$BIN_DIR/router.js"
    if [[ -f "$CONFIG_SRC" && ! -f "$CFG_DIR/config.json" ]]; then
      cp "$CONFIG_SRC" "$CFG_DIR/config.json"
      echo "已生成 $CFG_DIR/config.json —— 请填入真实 API 密钥"
    fi
    if [[ "${1:-}" != "--no-service" ]]; then
      sed "s|/Users/you|$HOME|g" "$SCRIPT_DIR/launchd/ai.model-router.plist" > "$HOME/Library/LaunchAgents/ai.model-router.plist"
      launchctl load -w "$HOME/Library/LaunchAgents/ai.model-router.plist" 2>/dev/null || true
      echo "launchd agent 已加载：launchctl list | grep model-router"
    fi
    ;;
  MINGW*|MSYS*|CYGWIN*)
    BIN_DIR="$HOME/.local/share/model-router"
    CFG_DIR="$HOME/.config/model-router"
    mkdir -p "$BIN_DIR" "$CFG_DIR"
    cp "$SRC" "$BIN_DIR/router.js"
    if [[ -f "$CONFIG_SRC" && ! -f "$CFG_DIR/config.json" ]]; then
      cp "$CONFIG_SRC" "$CFG_DIR/config.json"
      echo "已生成 $CFG_DIR/config.json —— 请填入真实 API 密钥"
    fi
    echo "Windows 环境已复制文件。开机自启请运行 windows/install-task.bat"
    ;;
esac
echo ""
echo "完成。验证：curl -s http://127.0.0.1:8790/health"
echo "（端口以 config.json 的 listen 为准）"