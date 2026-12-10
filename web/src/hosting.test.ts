import { expect, test } from "vitest"

import config from "../../vercel.json"
import redirects from "../public/_redirects?raw"

test.each([
  ["/zh-hans", "/zh-Hans.html"],
  ["/zh-hans/guide", "/zh-Hans-guide.html"],
  ["/zh-hant", "/zh-Hant.html"],
  ["/zh-hant/guide", "/zh-Hant-guide.html"],
])("소문자 %s는 한국어 fallback보다 먼저 중국어 HTML로 연결한다", (path, destination) => {
  const rewrite = config.rewrites.find((rule) => rule.source === path || rule.source === "/(.*)")
  expect(rewrite?.destination).toBe(destination)
})

test("Cloudflare 의 _redirects 는 vercel.json 의 rewrite 와 같은 주소를 같은 파일로 보낸다", () => {
  const cloudflare = redirects
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("#"))
    .map((line) => line.trim().split(/\s+/))
    .filter(([, , status]) => status === "200")
  const vercel = config.rewrites
    .filter((rule) => rule.source !== "/(.*)")
    .map((rule) => [rule.source, rule.destination, "200"])
  expect(cloudflare).toEqual(vercel)
})
