# ⛩️🦖 Godzenlla

Zen garden benchmarks with some Godzilla action!

## Prompt

> Build a detailed 3D Japanese garden in Three.js, with a button to release a 10 meters tall Godzilla that will destroy everything in the garden. Users on the local network must be able to use it.

## Setup

AMD Strix Halo 128GB with Ubuntu 26.10 running a [llama.cpp](https://github.com/ggml-org/llama.cpp) server for a [Pi agent](https://pi.dev/) in a Ubuntu 26.04 LXC container.

## Results

No speed benchmarks on purpose. Only the first shot result.

<!--### Muse Glimmer 1.5

![Godzilla](screenshots/muse-glimmer-1.5.png)

- [PLAY 🎮](results/muse-glimmer-1.5/public/index.html)

- [Source code](https://github.com/laurentpayot/godzenlla/tree/main/results/muse-glimmer-1.5)

- [Unsloth’s quants](https://huggingface.co/unsloth/Muse-Glimmer-1.5-30B-GGUF)

<details>
<summary>Llama.cpp script: Quantization Q8_K_XL, kv cache f16, context 512K</summary>
<pre>
llama-server \
  --model Muse-Glimmer-1.5-30B-Q8_0.gguf \
  --mmproj mmproj-Muse-Glimmer-1.5-30B-BF16.gguf \
  --model-draft dflash-Muse-Glimmer-1.5-30B-Q4_K_M.gguf \
  --spec-type draft-dflash --spec-draft-n-max 3 \
  --ctx-size 524288 \
  --gpu-layers 999 \
  --reasoning on \
  --reasoning-preserve \
  --chat-template-kwargs '{"reasoning_effort":"xhigh"}' \
  --temp 1.0 \
  --top-k 64 \
  --top-p 0.95 \
  --min-p 0.00 \
  --presence-penalty 0.0 \
  --repeat-penalty 1.0 \
  --kv-unified \
  --flash-attn on \
  --load-mode none \
  --cache-type-k f16 \
  --cache-type-v f16 \
  --no-ui \
  --port 8012 \
  --host 0.0.0.0
</pre>
</details>-->

### NemoChonk Nano 95B A7B Preview

![Godzilla](screenshots/nemochonk-nano.png)

- [PLAY 🎮](results/nemochonk-nano/dist/index.html)

- [Source code](https://github.com/laurentpayot/godzenlla/tree/main/results/nemochonk-nano)

- [Unsloth’s quants](https://huggingface.co/unsloth/NemoChonk-Nano-95B-A7B-Preview-GGUF)

<details>
<summary>Llama.cpp script: Quantization Q8_K_XL, kv cache f16, context 512K</summary>
<pre>
llama-server \
  --model NemoChonk-Nano-95B-A7B-Preview-UD-Q8_K_XL.gguf \
  --mmproj mmproj-BF16.gguf \
  --model-draft mtp-NemoChonk-Nano-95B-A7B-Preview-BF16.gguf \
  --spec-type draft-mtp --spec-draft-n-max 2 \
  --ctx-size 524288 \
  --gpu-layers 999 \
  --reasoning on \
  --reasoning-preserve \
  --chat-template-kwargs '{"reasoning_effort":"high"}' \
  --temp 1.0 \
  --top-k 20 \
  --top-p 1.0 \
  --min-p 0.005 \
  --presence-penalty 0.0 \
  --repeat-penalty 1.0 \
  --kv-unified \
  --flash-attn on \
  --load-mode none \
  --cache-type-k f16 \
  --cache-type-v f16 \
  --no-ui \
  --port 8012 \
  --host 0.0.0.0
</pre>
</details>

### Qwen 4 35B A3B

![Godzilla](screenshots/qwen4-35b.png)

- [PLAY 🎮](results/qwen4-35b/index.html)

- [Source code](https://github.com/laurentpayot/godzenlla/tree/main/results/qwen4-35b)

- [Unsloth’s quants](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF)

<details>
<summary>Llama.cpp script: Quantization Q8_K_XL, kv cache f16, context 512K</summary>
<pre>
llama-server \
  --model Qwen4-35B-A3B-UD-Q8_K_XL.gguf \
  --mmproj mmproj-BF16.gguf \
  --spec-type draft-mtp --spec-draft-n-max 2 \
  --ctx-size 524288 \
  --gpu-layers 999 \
  --reasoning on \
  --reasoning-preserve \
  --chat-template-kwargs '{"reasoning_effort":"xhigh"}' \
  --temp 1.0 \
  --top-p 0.95 \
  --top-k 20 \
  --min-p 0.00 \
  --presence-penalty 0.0 \
  --repeat-penalty 1.0 \
  --kv-unified \
  --flash-attn on \
  --load-mode none \
  --lazy-mode off \
  --cache-type-k f16 \
  --cache-type-v f16 \
  --no-ui \
  --port 8012 \
  --host 0.0.0.0
</pre>
</details>
