#!/bin/sh
# Vercel's build command. Previews are built by Blood; production is still built by Astro, so nothing
# here can change the live site.
set -eu
cd "$(dirname "$0")"

if [ "${VERCEL_ENV:-}" = production ]; then
  cd .. && exec npm run build
fi

version=0.0.22
# Blood needs Clang 16 or newer, and finds `clang` and `ld.lld` by those names. Amazon Linux, which
# Vercel builds on, adds a version to both the packages and the programs, so link the plain names.
tools=$(mktemp -d)
for v in 20 19 18; do
  if dnf install -y "clang$v" "lld$v"; then
    for name in clang clang++ lld ld.lld wasm-ld llvm-ar; do
      for file in "/usr/lib64/llvm$v/bin/$name" "/usr/bin/$name-$v"; do
        if [ -x "$file" ]; then ln -sf "$file" "$tools/$name"; break; fi
      done
    done
    break
  fi
done
export PATH="$tools:$PATH"
clang --version
ld.lld --version

curl -fsSLo /tmp/install-blood.sh "https://raw.githubusercontent.com/anomalyco/blood/v$version/tools/install/install.sh"
sh /tmp/install-blood.sh --version "$version"
export PATH="$HOME/.blood/bin:$PATH"

blood pkg fetch
blood test
blood run --release
rm -rf ../dist
mv dist ../dist
