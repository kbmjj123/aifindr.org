---
title: "AX Engine SGLang"
description: "CUDA replay of accepted DFlash2 tokens for SGLang serving."
permalink: /listings/code/ax-engine-sglang-ai-coding-tool/
---

<img src="https://cdn.aifindr.org/tools/1798518613531-pofquihz.png" alt="AX Engine SGLang" width="96" />

# AX Engine SGLang

> CUDA replay of accepted DFlash2 tokens for SGLang serving.

## Overview

AX Engine SGLang is an Apache-2.0 add-on with a self-hosted SGLang server launcher. It reconstructs Gated DeltaNet state for tokens accepted during DFlash2 speculative verification. At four concurrent requests on a 120 W Jetson Thor, AutomatosX measured 81.24 tok/s with stock SGLang 1.0.0 and 91.48 tok/s with AX replay. Both used Qwen3.8-27B NVFP4, DFlash2 block 8 and 128 greedy output tokens per request. The 20 paired outputs matched token for token. Each route logged 758 request-level verifications. This removes a difference in verification count as an explanation for the 12.6% throughput increase in that run. At eight concurrent requests, throughput was 114.76 vs. 139.96 tok/s and outputs matched in 18/20 pairs. Both mismatches and the 43-round difference came from a single 2,266-token prompt. The gain describes this specific workload and GPU. [Pinned report and measured data](https://github.com/defai-digital/ax-engine-sglang/blob/16bc3411c3932c6b273f9ec220913659056cd0cd/results/sglang_v1_stock_vs_ax_thor_2026-12-10/REPORT.md)

## Details

| | |
| --- | --- |
| Category | code |
| Pricing | free |
| Website | [github.com](<https://github.com/defai-digital/ax-engine-sglang>) |

## Screenshots

![AX Engine SGLang screenshot](https://cdn.aifindr.org/tools/1798518615566-1auqw8ck.png)

---

Submitted by [Pzalms](https://defai.digital) — discovered and contributed to [aifindr.org](https://aifindr.org).

[View full listing on aifindr.org](https://aifindr.org/tools/code/ax-engine-sglang-ai-coding-tool) · [Browse all listings](https://kbmjj123.github.io/aifindr.org/)
