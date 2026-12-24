#!/bin/sh
# Vercel's build command. Previews are built by Blood; production is still built by Astro, so nothing
# here can change the live site.
set -eu
cd "$(dirname "$0")"

if [ "${VERCEL_ENV:-}" = production ]; then
  cd .. && exec npm run build
fi

version=0.0.22
# Blood needs Clang 16 or newer. Vercel's image names its packages by version.
for v in 20 19 18 17; do
  if dnf install -y -q "clang$v" "lld$v"; then
    BLOOD_CC=$(command -v "clang-$v" || command -v clang)
    export BLOOD_CC
    break
  fi
done

curl -fsSLo /tmp/install-blood.sh "https://raw.githubusercontent.com/anomalyco/blood/v$version/tools/install/install.sh"
sh /tmp/install-blood.sh --version "$version"
export PATH="$HOME/.blood/bin:$PATH"

blood test
blood run --release
rm -rf ../dist
mv dist ../dist
