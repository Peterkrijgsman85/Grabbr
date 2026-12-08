#!/bin/zsh
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js ontbreekt. Installeer Node.js 26 LTS met npm 11."
  exit 1
fi
if ! NODE_VERSION="$(node --version 2>&1)"; then
  echo "$NODE_VERSION"
  echo "Node.js kon niet starten. Herstel of herinstalleer Node.js 26 LTS en probeer opnieuw."
  exit 1
fi
if ! NPM_VERSION="$(npm --version 2>&1)"; then
  echo "$NPM_VERSION"
  echo "npm kon niet starten. Herstel de Node.js 26-installatie en probeer opnieuw."
  exit 1
fi
NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
NPM_MAJOR="${NPM_VERSION%%.*}"
if [ "$NODE_MAJOR" != "26" ] || [ "$NPM_MAJOR" != "11" ]; then
  echo "Grabbr 1.0.2 vereist Node.js 26 en npm 11; gevonden Node $NODE_VERSION en npm $NPM_VERSION."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Electron wordt eenmalig geïnstalleerd…"
  npm install
fi
npm start
