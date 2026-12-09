// 产物路径判定单元测试：确认真产物命中、官网营销资产不命中。
//
// 这条判定直接决定 L3 能否给 VERIFIED——历史上三次假阳性都栽在产物识别上：
// 10xhuman 的 logo、photogenerai 的营销示例图、nanoaiprompts 的 lottie 动画。
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const src = readFileSync('scripts/try-tool.mjs', 'utf8')

// 从源文件里抽出判定相关的定义，避免测试与实现漂移
const seg = src.match(/const MARKETING_PATH_SEGMENT = .*/)[0]
const artifactSeg = src.match(/const ARTIFACT_PATH_SEGMENT = .*/)[0]
const artifactIdSeg = src.match(/const ARTIFACT_ID_SEGMENT = .*/)[0]
// 函数体里有嵌套的 {}，用下一个顶层注释作为结束标记
const fnStart = src.indexOf('function isGeneratedPath(url) {')
const fnEnd = src.indexOf('\n// 第三方「资源托管', fnStart)
assert.ok(fnStart > 0 && fnEnd > fnStart, '在 try-tool.mjs 里找不到 isGeneratedPath 定义')
const fn = src.slice(fnStart, fnEnd)
const evalFn = new Function(`${seg}\n${artifactSeg}\n${artifactIdSeg}\n${fn}\nreturn isGeneratedPath`)
const isGeneratedPath = evalFn()

test('isGeneratedPath 识别真实产物路径', () => {
  const cases = [
    'https://storage.videoupscaler.video/video/family-birthday-after-6s-30fps.mp4',
    'https://storage.videoupscaler.video/image/9',
    'https://videoupscaler.video/_next/image?url=https%3A%2F%2Fstorage.videoupscaler.video%2Fimage%2F9',
    'https://replicate.delivery/replicate/v1/output/abc/out-0.png',
    'https://example.com/api/generate/result.png',
    'blob:https://x.com/abc-123',
    'https://x.com/view?job=42',
  ]
  for (const url of cases) {
    assert.equal(isGeneratedPath(url), true, `应命中产物：${url}`)
  }
})

test('isGeneratedPath 排除官网静态资产与营销目录', () => {
  const cases = [
    // lottie 动画（.lottie 实为 zip），nanoaiprompts 假阳性的元凶
    'https://lottie.host/f16df032-86b0-4178-98dc-de87745f1bfc/4UxxoX0mti.lottie',
    // ugcfy.ai 假阳性：同站子域的营销示例 mp4
    'https://media.ugcfy.ai/marketing/landing/examples-1.mp4',
    'https://x.com/examples/video/1.mp4',
    'https://x.com/demo/output/1.png',
    'https://x.com/marketing/output/1.png',
    'https://nanoaiprompts.com/assets/images/logo.webp',
    'https://photogenerai.com/images/photo-generator/fusion-before.jpg',
    'https://videoupscaler.video/_next/image?url=%2Fimgs%2Fanime-before-after.png&w=640&q=60',
    'https://x.com/img/photo.jpg',
  ]
  for (const url of cases) {
    assert.equal(isGeneratedPath(url), false, `不应命中产物：${url}`)
  }
})
