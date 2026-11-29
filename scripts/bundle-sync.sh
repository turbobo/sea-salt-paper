#!/usr/bin/env bash
# 兼容入口：调用通用脚本 MyApp/git_bundle/git-bundle-kit/bundle-sync.sh，项目目录固定为本项目
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
exec bash "$SCRIPT_DIR/../../git_bundle/git-bundle-kit/bundle-sync.sh" "$SCRIPT_DIR/.." "$@"
