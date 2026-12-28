#!/usr/bin/env bash
# Downloads the speech model (about 490 MB, CC-BY-4.0 by NVIDIA) into worker/models.
set -euo pipefail
name=sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8
dir="${1:-$(cd "$(dirname "$0")/.." && pwd)/models}"
if [ -f "$dir/$name/encoder.int8.onnx" ] && [ -f "$dir/$name/tokens.txt" ]; then
  echo "The speech model is already installed in $dir/$name"
  exit 0
fi
mkdir -p "$dir"
curl -fL "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$name.tar.bz2" | tar -xj -C "$dir"
echo "Installed in $dir/$name"
